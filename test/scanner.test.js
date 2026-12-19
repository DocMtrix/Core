import test from 'node:test';
import assert from 'node:assert/strict';
import { scanMarkdown } from '../src/index.js';

const fence = (label, text) => ['```' + label, text, '```'].join('\n');
const marker = name => '<!-- docmtrix:step ' + name + ' -->';
const ids = doc => scanMarkdown(doc).findings.map(f => f.rule);

test('finds POSIX syntax in PowerShell with accurate line', () => {
  const r = scanMarkdown('# Setup\n' + fence('powershell', 'export APP_MODE=dev'));
  assert.equal(r.findings[0].rule, 'DP001');
  assert.equal(r.findings[0].line, 3);
  assert.ok(!r.findings[0].message.includes('APP_MODE'));
});
test('finds PowerShell syntax in bash', () => {
  assert.deepEqual(ids(fence('bash', 'Get-ChildItem')), ['DP002']);
  assert.deepEqual(ids(fence('sh', '$env:MODE = "dev"')), ['DP002']);
});
test('does not flag native shell examples', () => {
  assert.deepEqual(ids(fence('bash','export MODE=dev')), []);
  assert.deepEqual(ids(fence('pwsh','$env:MODE = "dev"')), []);
});
test('ignores non-shell, unlabeled fences and prose', () => {
  assert.deepEqual(ids(['export X=y', fence('js','export X=y'), fence('','Get-ChildItem')].join('\n')), []);
});
test('ignores comments and quoted examples', () => {
  assert.deepEqual(ids(fence('powershell','# export X=y\n"export X=y"')), []);
});
test('ignores a top-level HTML comment and preserves later markers and line numbers', () => {
  const source = [
    '   <!--',
    fence('powershell', 'export APP_MODE=dev'),
    '-->',
    marker('visible'),
    fence('powershell', 'export APP_MODE=dev'),
    marker('visible'),
    fence('bash', 'echo hi'),
  ].join('\n');
  const result = scanMarkdown(source);
  assert.deepEqual(result.findings.map(f => [f.rule, f.line]), [['DP001', 8]]);
  assert.deepEqual(result.steps, [{ step: 'visible', present: ['powershell', 'bash'], missing: [] }]);
});
test('does not treat comment delimiters inside a fence as Markdown comments', () => {
  const source = [fence('powershell', '<!--\nexport APP_MODE=dev'), '<!--', fence('powershell', 'export HIDDEN=1')].join('\n');
  assert.deepEqual(scanMarkdown(source).findings.map(f => [f.rule, f.line]), [['DP001', 3]]);
});
test('tracks paired setup variants, shell alias and CRLF', () => {
  const doc = [marker('init'),'',fence('bash','echo hi'),marker('init'),fence('pwsh','Write-Host hi')].join('\r\n');
  const r = scanMarkdown(doc);
  assert.deepEqual(r.steps, [{step:'init',present:['bash','powershell'],missing:[]}]);
  assert.deepEqual(r.findings, []);
});
test('reports missing target on an opted-in step only', () => {
  const r = scanMarkdown([marker('init'),fence('bash','echo hi')].join('\n'));
  assert.deepEqual(r.steps[0].missing,['powershell']);
  assert.deepEqual(r.findings.map(f=>f.rule),['DP005']);
});
test('empty and whitespace-only fences do not satisfy a required shell', () => {
  for (const content of ['', ' \t\n  ']) {
    const doc = [marker('init'), fence('bash', 'echo hi'),
      marker('init'), fence('powershell', content)].join('\n');
    const result = scanMarkdown(doc);
    assert.deepEqual(result.steps, [{ step: 'init', present: ['bash'], missing: ['powershell'] }]);
    assert.deepEqual(result.findings.map(f => f.rule), ['DP005']);
  }
});
test('does not require variants for unmarked blocks', () => {
  assert.deepEqual(ids(fence('bash','echo hi')), []);
});
test('reports detached marker and missing variants', () => {
  assert.deepEqual(ids([marker('install'),'Explain setup',fence('bash','echo hi')].join('\n')), ['DP003','DP005']);
});
test('reports an unsupported label on a marked step', () => {
  assert.deepEqual(ids([marker('install'),fence('shell','echo hi')].join('\n')), ['DP005','DP004']);
});
test('allows custom shell targets and deduplicates aliases', () => {
  const r = scanMarkdown([marker('init'),fence('ps1','Write-Host hi')].join('\n'), {requireShells:['pwsh','powershell']});
  assert.deepEqual(r.findings, []);
});
test('rejects unknown target shells', () => {
  assert.throws(()=>scanMarkdown('', {requireShells:['python']}), /supported shell labels/);
});
test('handles tilde and longer fences without opening nested examples', () => {
  const doc = ['````markdown','```powershell','export X=y','```','````','~~~powershell','source env.sh','~~~'].join('\n');
  const r = scanMarkdown(doc);
  assert.deepEqual(r.findings.map(f=>[f.rule,f.line]),[['DP001',7]]);
});
test('shorter tilde fences do not close a longer shell block', () => {
  for (const closing of ['~~~~', '~~~~~']) {
    const markdown = [
      '~~~~powershell',
      'export APP_MODE=dev',
      '~~~',
      'source env.sh',
      closing,
      'export OUTSIDE=1',
    ].join('\n');
    assert.deepEqual(
      scanMarkdown(markdown).findings.map(finding => [finding.rule, finding.line]),
      [['DP001', 2], ['DP001', 4]],
      closing,
    );
  }
});
test('unclosed fences are treated as fenced content through EOF', () => {
  assert.deepEqual(ids('```powershell\nexport X=y'), ['DP001']);
});
test('setup coverage is isolated by document', () => {
  const first = scanMarkdown(marker('init')+'\n'+fence('bash','echo hi'));
  const second = scanMarkdown(marker('init')+'\n'+fence('powershell','Write-Host hi'));
  assert.deepEqual(first.steps[0].missing,['powershell']);
  assert.deepEqual(second.steps[0].missing,['bash']);
});
test('findings omit raw log/command contents that can hold credentials', () => {
  const r = scanMarkdown(fence('powershell','export TOKEN=super-secret'));
  assert.ok(!JSON.stringify(r).includes('super-secret'));
});
