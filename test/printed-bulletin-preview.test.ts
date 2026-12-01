import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// The printed bulletin preview (#844): tools/printed-bulletin-preview/.
// Drawing the pages needs Chrome, so it runs in its own workflow; these tests
// cover the fake Google Docs, the made-up layouts, and the pass/fail rules.
const tool = (file: string) => require(`../tools/printed-bulletin-preview/${file}`);
const { createDocumentModel } = tool('fake-document-app.cjs');
const { VARIANTS } = tool('made-up-data.cjs');
const { readAppsScript, buildVariant, checkStructure, splitPages, documentHtml } = tool('build.cjs');
const { evaluate, summaryMarkdown } = tool('fit-check.cjs');
const { parseArgs } = tool('preview.cjs');

const repoFile = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8');

function letterBody() {
  const model = createDocumentModel();
  const body = model.createBody();
  body.clear();
  body.setPageWidth(792).setPageHeight(612).setMarginTop(28).setMarginBottom(28).setMarginLeft(14).setMarginRight(14);
  return { model, body };
}

describe('the fake Google Docs', () => {
  it('records tables, widths, padding and each character’s type', () => {
    const { body } = letterBody();
    const table = body.appendTable([['', '', '']]);
    table.setColumnWidth(0, 368).setColumnWidth(1, 28).setColumnWidth(2, 368).setBorderWidth(0);
    const cell = table.getCell(0, 2);
    cell.setPaddingLeft(0);
    const paragraph = cell.appendParagraph('主席 Chairman');
    paragraph.editAsText().setFontSize(10).setFontFamily('Times New Roman').setFontFamily(0, 1, 'UoqMunThenKhung');
    expect(table.widths).toEqual({ 0: 368, 1: 28, 2: 368 });
    expect(cell.padding).toEqual({ top: 5, bottom: 5, left: 0, right: 5 });
    expect(paragraph.chars.map((c: { font: string }) => c.font).slice(0, 4)).toEqual(['UoqMunThenKhung', 'UoqMunThenKhung', 'Times New Roman', 'Times New Roman']);
    expect(paragraph.chars.every((c: { size: number }) => c.size === 10)).toBe(true);
  });

  it('throws on, and lists, anything it doesn’t have', () => {
    const { model, body } = letterBody();
    expect(() => body.appendListItem('x')).toThrow(/no Body\.appendListItem/);
    expect(() => model.DocumentApp.HorizontalAlignment.START).toThrow(/no HorizontalAlignment\.START/);
    expect(() => body.appendParagraph('x').setAttributes({ BOLD: true })).toThrow(/BOLD/);
    expect([...model.unknown].sort()).toEqual(['Attribute.BOLD', 'Body.appendListItem', 'HorizontalAlignment.START']);
  });

  it('rejects a text range outside the paragraph, as Docs does', () => {
    const { body } = letterBody();
    expect(() => body.appendParagraph('abc').editAsText().setBold(1, 3, true)).toThrow(/outside "abc"/);
  });
});

describe('the made-up layouts', () => {
  const source = readAppsScript(join(__dirname, '..', 'google-apps-script'));
  const built = Object.fromEntries(VARIANTS.map((variant: { name: string }) => [variant.name, buildVariant(source, variant)]));

  it('covers Queens Regular, Queens Communion and Brooklyn, each in a long week too, and a long passage in each place', () => {
    expect(Object.keys(built).sort()).toEqual([
      'brooklyn-regular',
      'brooklyn-regular-long-verse',
      'brooklyn-regular-long-week',
      'brooklyn-regular-very-long-verse',
      'queens-communion',
      'queens-communion-long-week',
      'queens-communion-very-long-verse',
      'queens-regular',
      'queens-regular-chinese-smaller',
      'queens-regular-english-smaller',
      'queens-regular-long-week',
      'queens-regular-very-long-verse',
    ]);
  });

  // Each language's own size, and 10 points for the headings and references.
  type Run = { text: string; chars: Array<{ size: number }> };
  const paragraphsOf = (container: { children: Array<Run & { kind: string; rows?: Array<{ cells: never[] }> }> }): Run[] =>
    container.children.flatMap((child) => (child.kind === 'P' ? [child] : child.rows!.flatMap((row) => row.cells.flatMap(paragraphsOf))));
  it.each([
    ['queens-regular-english-smaller', 10, 9],
    ['queens-regular-chinese-smaller', 9.5, 10],
    ['queens-regular-very-long-verse', 7, 6],
    ['queens-communion-very-long-verse', 7, 6],
    ['brooklyn-regular-long-verse', 10, 9],
    ['brooklyn-regular-very-long-verse', 10, 6.5],
  ])('prints %s with Chinese at %s points and English at %s, and nothing else under 10', (name, chinese, english) => {
    const { body, bibleText } = built[name];
    const paragraphs = paragraphsOf(body);
    const sizesOf = (text: string) => {
      const found = paragraphs.filter((paragraph) => paragraph.text === text);
      expect(found).toHaveLength(1);
      return [...new Set(found[0].chars.map(({ size }) => size))];
    };
    expect(bibleText.smallest).toBe(1);
    expect(bibleText.texts.map(sizesOf)).toEqual([[chinese], [english]]);
    const others = paragraphs.filter(({ text }) => /\S/.test(text) && !bibleText.texts.includes(text));
    expect(Math.min(...others.flatMap(({ chars }) => chars.map(({ size }) => size)))).toBe(10);
    expect(checkStructure(body, bibleText).smallText).toEqual([]);
    expect(VARIANTS.find((variant: { name: string }) => variant.name === name).mustFit).toBe(true);
  });

  const names: string[] = VARIANTS.map((variant: { name: string }) => variant.name);
  it.each(names)('builds %s with the repository’s Apps Script and nothing the fake lacks', (name: string) => {
    const result = built[name];
    expect(result.unknownCalls).toEqual([]);
    expect(result.missingUrls).toEqual([]);
    expect(result.unknownImages).toEqual([]);
    expect(splitPages(result.body).length).toBeGreaterThan(1);
    // Today's layouts keep every run at 10 pt or more and within its width.
    // A long Bible passage may be smaller (#889).
    expect(checkStructure(result.body, result.bibleText)).toEqual({ smallText: [], tooWide: [], unknownFonts: [] });
  });

  it('prints the made-up announcements, Bible text and names', () => {
    const html = documentHtml(built['queens-regular-long-week'].body, 'q');
    expect(html).toContain('Samuel Wang');
    expect(html).toContain('Surely He took up our infirmities');
    expect(html).toContain('溫保羅');
  });

  // Pictures as the script sizes them, in document order, in CSS pixels.
  type Container = { children: Array<{ kind: string; inline?: Array<{ type: string; w: number; h: number }>; rows?: Array<{ cells: Container[] }> }> };
  const pictures = (container: Container): Array<[number, number]> => container.children.flatMap((child) => (child.kind === 'P'
    ? child.inline!.filter((item) => item.type === 'image').map((item): [number, number] => [item.w, item.h])
    : child.rows!.flatMap((row) => row.cells.flatMap(pictures))));

  it.each(names)('draws every picture in %s at the size the script sets', (name: string) => {
    const { body } = built[name];
    const drawn = [...documentHtml(body, name).matchAll(/class="img" style="width:(\d+)px;height:(\d+)px"/g)]
      .map((match): [number, number] => [Number(match[1]), Number(match[2])]);
    expect(drawn).toEqual(pictures(body));
    expect(drawn.length).toBeGreaterThan(0);
  });

  it('draws the Communion cover’s Last Supper at its printed 240 × 190 pt, and the logo and app code at their own sizes', () => {
    const sizes = pictures(built['queens-communion'].body).map(([w, h]) => [w * 0.75, h * 0.75]);
    // 947 × 749 px at the 320-pixel cap: 3.33 × 2.63 in, as the Word copy prints it.
    expect(sizes).toContainEqual([240, 189.75]);
    // The 48-pixel logo, and the app code at the footer's 50 pixels.
    expect(sizes).toContainEqual([36, 36]);
    expect(sizes).toContainEqual([37.5, 37.5]);
  });

  it('draws the Regular cover’s church sketch at the 460-pixel cap, in its own shape', () => {
    // 1253 × 674 px scaled to 460 px wide: 247 px tall, 345 × 185.25 pt.
    expect(pictures(built['queens-regular'].body)).toContainEqual([460, 247]);
    expect(pictures(built['brooklyn-regular'].body)).toContainEqual([460, 247]);
  });
});

describe('the tool’s source', () => {
  it('writes no range of non-ASCII characters literally, so normalising a character can’t widen it', () => {
    // A CJK class once ran from 豈, which Unicode normalisation had turned
    // from U+F900 into U+8C48, so it took in Hangul, private use, and
    // surrogates. Ranges are written as \u escapes instead.
    const { readdirSync } = require('node:fs');
    for (const file of readdirSync(join(__dirname, '..', 'tools/printed-bulletin-preview')).filter((f: string) => f.endsWith('.cjs'))) {
      const source = repoFile(`tools/printed-bulletin-preview/${file}`);
      expect({ file, ranges: source.match(/[^\x00-\x7F]-[^\x00-\x7F]/g) ?? [] }).toEqual({ file, ranges: [] });
    }
  });
});

describe('the checks on the Doc’s structure', () => {
  it('flags type under 10 pt and anything wider than where it sits', () => {
    const { body } = letterBody();
    body.appendParagraph('small print').editAsText().setFontSize(9);
    body.appendParagraph('   ').editAsText().setFontSize(1);
    body.appendTable([['too wide']]).setColumnWidth(0, 800);
    const spread = body.appendTable([['', '', '']]);
    spread.setColumnWidth(0, 368).setColumnWidth(1, 28).setColumnWidth(2, 368);
    // Into the half's padding is fine; past the half is not.
    spread.getCell(0, 0).appendTable([['fits']]).setColumnWidth(0, 360);
    spread.getCell(0, 2).appendTable([['over']]).setColumnWidth(0, 370);
    spread.getCell(0, 2).appendImage({ w: 500, h: 100 });
    body.appendParagraph('').appendPageBreak();
    body.appendParagraph('page two').editAsText().setFontSize(10).setFontFamily('Comic Sans MS');

    const findings = checkStructure(body);
    expect(findings.smallText).toEqual([{ page: 1, size: 9, text: 'small print' }]);
    expect(findings.tooWide.map((f: { page: number; what: string; widthPt: number; availablePt: number }) => [f.page, f.what, f.widthPt, f.availablePt])).toEqual([
      [1, 'table', 800, 764],
      [1, 'table', 370, 368],
      [1, 'image', 375, 368],
    ]);
    expect(findings.unknownFonts).toEqual(['Comic Sans MS']);
  });

  it('allows type under 10 pt only for the week’s exact passage, down to its smallest size (#889)', () => {
    const { body } = letterBody();
    const bibleText = { smallest: 9, texts: ['耶穌哭了。', 'Jesus wept.'] };
    const sized = (text: string, size: number) => body.appendParagraph(text).editAsText().setFontSize(size);
    sized('耶穌哭了。', 9);
    sized('Jesus wept.', 9.5);
    sized('Jesus wept.', 8.5);
    sized('Jesus wept. Pray.', 9);
    sized('Announcements', 9.5);

    expect(checkStructure(body, bibleText).smallText.map((run: { size: number; text: string }) => [run.text, run.size])).toEqual([
      ['Jesus wept.', 8.5],
      ['Jesus wept. Pray.', 9],
      ['Announcements', 9.5],
    ]);
    // Without a passage, such as for an older Apps Script, nothing may be smaller.
    expect(checkStructure(body).smallText).toHaveLength(5);
  });

  it('lets only the box set the line height of visible type under 10 pt', () => {
    const { body } = letterBody();
    body.appendParagraph('eight and a half 約翰').editAsText().setFontSize(8.5);
    body.appendParagraph('ten').editAsText().setFontSize(10);
    // Spacers and rules, which are smaller but show no text, and text partly
    // at 10 points keep the browser's way.
    body.appendParagraph('').setAttributes({ FONT_SIZE: 1 });
    body.appendParagraph(' ').editAsText().setFontSize(3);
    body.appendParagraph('part ten').editAsText().setFontSize(10).setFontSize(0, 3, 8);
    const boxes = [...documentHtml(body, 'test').matchAll(/<div class="p" style="([^"]*)">(.*?)<\/div>/g)];
    expect(boxes.map(([, style, inner]) => [/^font-size:/.test(style), inner.includes('line-height:0')])).toEqual([
      [false, false], // the body's first, empty paragraph
      [true, true],
      [false, false],
      [false, false],
      [false, false],
      [false, false],
    ]);
    expect(boxes[1][1]).toMatch(/^font-size:8.5pt;/);
  });

  it('draws one sheet per page, with the text escaped', () => {
    const { body } = letterBody();
    body.appendParagraph('<b>one</b>').appendPageBreak();
    body.appendParagraph('two');
    const html = documentHtml(body, 'test');
    expect(html.match(/class="sheet"/g)).toHaveLength(2);
    expect(html).toContain('&lt;b&gt;one&lt;/b&gt;');
    expect(html).toContain('window.__fit');
  });

  it('draws the Word copy in Songti TC at its exact line heights', () => {
    const { body } = letterBody();
    const mixed = body.appendParagraph('主席 Chairman');
    mixed.editAsText().setFontSize(10).setFontFamily('Times New Roman').setFontFamily(0, 1, 'UoqMunThenKhung');
    mixed.setLineSpacing(1);
    body.appendParagraph('').appendInlineImage({ w: 48, h: 48 });
    const wordCopy = { chineseFont: 'Songti TC', lineHeight: 1.15 };
    const html = documentHtml(body, 'test', { wordCopy });
    // The Chinese font's run is all Songti TC; the English run's Chinese would be too.
    expect(html).toContain(`font-family:'Songti TC', 'Noto Serif CJK TC'`);
    expect(html).toContain(`font-family:'Times New Roman', 'Liberation Serif', 'Tinos', 'Songti TC'`);
    // 1.15 × 10 pt × single spacing, not the Doc's font-based height.
    expect(html).toContain('line-height:11.50pt">');
    // A paragraph with a picture keeps the Doc's own height: Arial's 1.117 × 11 pt × 1.15.
    expect(html).toContain('line-height:14.13pt">');
    expect(documentHtml(body, 'test')).not.toContain('Songti TC');
  });

  it('reads the Word copy’s font and line height from the Apps Script', () => {
    const source = readAppsScript(join(__dirname, '..', 'google-apps-script'));
    expect(buildVariant(source, VARIANTS[0]).wordCopy).toEqual({ chineseFont: 'Songti TC', lineHeight: 1.15 });
  });
});

describe('the pass/fail rules', () => {
  const clean = { smallText: [], tooWide: [], unknownCalls: [], missingUrls: [], unknownImages: [], unknownFonts: [] };
  const result = (halves: Array<[number, number]>, extra = {}) => ({
    ...clean,
    pages: halves.map(([left, right], index) => ({ page: index + 1, slackPt: Math.min(left, right), panels: { left, right } })),
    ...extra,
  });

  it('fails any overflow when there is no base', () => {
    const outcome = evaluate({ q: result([[10, -2]]) }, null);
    expect(outcome.failures).toEqual(['q, page 1, right half: overflows by 2 pt']);
  });

  it('fails a half that fit on the base, or one that was over and grew', () => {
    const outcome = evaluate(
      { q: result([[-3, -20], [5, -12]]) },
      { q: result([[4, -20], [5, -10]]) },
    );
    expect(outcome.failures).toEqual([
      'q, page 1, left half: overflows by 3 pt; it fit on the base, with 4 pt to spare',
      'q, page 2, right half: overflows by 12 pt, 2 pt more than on the base',
    ]);
    // Over by the same as on the base: the model's heights run long there.
    expect(outcome.notes).toEqual(['q, page 1, right half: overflows by 20 pt, as on the base (20 pt), so not because of this change; a real Doc shows whether it fits']);
  });

  it('fails a layout that must fit, even when it’s over on the base too (#889)', () => {
    const head = { long: result([[-3, 5]]), other: result([[-3, 5]]) };
    const base = { long: result([[-90, 5]]), other: result([[-90, 5]]) };
    const outcome = evaluate(head, base, { mustFit: ['long'] });
    expect(outcome.failures).toEqual(['long, page 1, left half: overflows by 3 pt; this layout must fit']);
    expect(outcome.notes).toEqual([expect.stringContaining('other, page 1, left half: overflows by 3 pt, as on the base')]);
  });

  it('fails an overflowing page the base doesn’t have, and notes a new page count', () => {
    const outcome = evaluate({ q: result([[1, 1], [1, -1]]) }, { q: result([[1, 1]]) });
    expect(outcome.failures).toEqual(['q, page 2, right half: overflows by 1 pt, a page the base doesn\'t have']);
    expect(outcome.notes).toEqual(['q: 2 pages, 1 on the base']);
  });

  it('fails small type, widths and gaps in the fake whatever the base', () => {
    const head = result([[1, 1]], {
      smallText: [{ page: 1, size: 9, text: 'x' }],
      tooWide: [{ page: 1, what: 'table', widthPt: 370, availablePt: 368, text: 'y' }],
      unknownCalls: ['Body.appendListItem'],
      missingUrls: ['https://example.org'],
      unknownImages: ['abc'],
      unknownFonts: ['Georgia'],
    });
    const outcome = evaluate({ q: head }, { q: head });
    expect(outcome.failures).toHaveLength(5);
    expect(outcome.notes).toEqual([expect.stringContaining('font Georgia')]);
  });

  it('writes a summary with every half and its base', () => {
    const outcome = evaluate({ q: result([[12, -2]]) }, { q: result([[12, -2]]) });
    const summary = summaryMarkdown(outcome, { baseLabel: 'release-candidate (1234abcd)', pageCounts: { q: 1, b: 3 } });
    expect(summary.split('\n')[0]).toBe('## Printed bulletin preview');
    expect(summary).toContain('**Every page fits.**');
    expect(summary).toContain('Pages drawn: q (1), b (3).');
    expect(summaryMarkdown(outcome, { wordCopy: 'Songti TC' })).toMatch(/^## Printed bulletin preview in Songti TC\n[\s\S]*Chinese in Songti TC, at the copy's exact line heights/);
    expect(summary).toContain('| q | page 1, left half | +12 | +12 |  |');
    expect(summary).toContain('| q | page 1, right half | −2 | −2 | over on the base too |');
    expect(summaryMarkdown(evaluate({ q: result([[-1, 1]]) }, null))).toContain('**1 problem:**');
    // A fraction of a point over says so, not "0".
    const fraction = evaluate({ q: result([[-0.3, 1]]) }, null);
    expect(fraction.failures).toEqual(['q, page 1, left half: overflows by under 1 pt']);
    expect(summaryMarkdown(fraction)).toContain('| q | page 1, left half | −<1 | — | overflows |');
  });

  it('reads its options', () => {
    expect(parseArgs(['--out', '/tmp/x', '--base=none', '--only', 'a,b'])).toMatchObject({ out: '/tmp/x', base: 'none', only: ['a', 'b'] });
    expect(parseArgs(['--word-copy', '--word-font', 'Songti SC'])).toMatchObject({ wordCopy: true, wordFont: 'Songti SC' });
    expect(() => parseArgs(['--bogus'])).toThrow(/Unknown option/);
  });
});

describe('the Printed Bulletin Preview workflow', () => {
  const workflow = repoFile('.github/workflows/printed-bulletin-preview.yml');

  it('runs on pull requests into release-candidate and main that touch the Apps Script or the tool, and by hand', () => {
    expect(workflow).toMatch(/pull_request:\n {4}branches:\n {6}- release-candidate\n {6}- main\n {4}paths:\n {6}- 'google-apps-script\/\*\*'\n {6}- 'tools\/printed-bulletin-preview\/\*\*'/);
    expect(workflow).toContain('workflow_dispatch:');
    expect(workflow).not.toContain('pull_request_target');
  });

  it('reads only, uses no secrets, runs on Linux, and pins its actions', () => {
    expect(workflow).toMatch(/^permissions:\n {2}contents: read\n/m);
    expect(workflow).not.toMatch(/:\s*write\b/);
    expect(workflow).not.toMatch(/\$\{\{\s*secrets\.|^\s+environment:/m);
    expect(workflow.match(/runs-on: .*/g)).toEqual(['runs-on: ubuntu-latest']);
    expect(workflow).toContain('persist-credentials: false');
    for (const [, ref] of workflow.matchAll(/uses: [\w./-]+@(\S+)/g)) expect(ref).toMatch(/^[0-9a-f]{40}$/);
  });

  it('passes pull request values to scripts only through environment variables', () => {
    const lines = workflow.split('\n');
    lines.forEach((line, index) => {
      const key = /^(\s*(?:-\s+)?)run:(.*)$/.exec(line);
      if (!key) return;
      const script = [key[2]];
      for (const next of lines.slice(index + 1)) {
        if (next.trim() && next.search(/\S/) <= key[1].length) break;
        script.push(next);
      }
      expect(script.join('\n')).not.toContain('${{');
    });
  });

  it('compares with the base branch and uploads the pages even when a check fails', () => {
    expect(workflow).toContain('node tools/printed-bulletin-preview/preview.cjs --out "$RUNNER_TEMP/printed-bulletin-preview" --base "$PREVIEW_BASE" --fonts "$RUNNER_TEMP/fonts"');
    // The bulletin's own Chinese font, pinned and checked.
    expect(workflow).toMatch(/google\/fonts\/[0-9a-f]{40}\/ofl\/uoqmunthenkhung\/UoqMunThenKhung-Regular\.ttf/);
    expect(workflow).toContain('sha256sum -c -');
    expect(workflow).toMatch(/- name: Upload the pages\n\s+id: upload\n\s+if: \$\{\{ !cancelled\(\) \}\}/);
    expect(workflow).toContain('name: printed-bulletin-preview');
  });

  it('links the page images at the top of the run summary', () => {
    const step = workflow.slice(workflow.indexOf('- name: Link the pages in the run summary'));
    expect(step).toMatch(/if: \$\{\{ !cancelled\(\) \}\}/);
    expect(step).toContain('ARTIFACT_URL: ${{ steps.upload.outputs.artifact-url }}');
    expect(step).toContain('[Download the page images]($ARTIFACT_URL)');
    // The link goes under the summary's heading, before the table.
    expect(step.indexOf('head -n 1 "$SUMMARY"')).toBeLessThan(step.indexOf('$ARTIFACT_URL)'));
    expect(step.indexOf('$ARTIFACT_URL)')).toBeLessThan(step.indexOf('tail -n +2 "$SUMMARY"'));
    expect(step).toContain('>> "$GITHUB_STEP_SUMMARY"');
  });

  it('is in the bulletin docs and the list of checks', () => {
    expect(repoFile('docs/operations/bulletin-automation.md')).toContain('## Printed bulletin preview');
    expect(repoFile('docs/CONTRIBUTING.md')).toContain('### `Printed Bulletin Preview` (`.github/workflows/printed-bulletin-preview.yml`)');
  });
});

describe('the Printed Bulletin Songti Preview workflow', () => {
  const workflow = repoFile('.github/workflows/printed-bulletin-songti-preview.yml');

  it('runs only on the release PR into main, and by hand', () => {
    expect(workflow).toMatch(/pull_request:\n {4}branches:\n {6}- main\n {2}workflow_dispatch:/);
    expect(workflow).toContain("github.head_ref == 'release-candidate' &&\n        github.event.pull_request.head.repo.full_name == github.repository");
    expect(workflow).not.toContain('pull_request_target');
    expect(workflow).not.toMatch(/^\s+workflow_run:/m);
  });

  it('waits on Linux for the iOS key screens join, then draws on a Mac', () => {
    const wait = workflow.slice(workflow.indexOf('\n  wait:\n'), workflow.indexOf('\n  preview:\n'));
    const preview = workflow.slice(workflow.indexOf('\n  preview:\n'));
    expect(wait).toContain('runs-on: ubuntu-latest');
    expect(wait).toContain('ios-key-screens.yml/runs?head_sha=$SHA&event=pull_request');
    expect(wait).toContain('select(.name == "iOS key screens join")');
    expect(preview).toContain('needs: wait');
    expect(preview).toContain('runs-on: macos-26');
    expect(preview).toContain('--word-copy');
  });

  it('reads only, uses no secrets, and pins its actions', () => {
    expect(workflow).toMatch(/^permissions:\n {2}contents: read\n/m);
    expect(workflow).not.toMatch(/:\s*write\b/);
    expect(workflow.match(/^\s+actions: read$/gm)).toHaveLength(1);
    expect(workflow).not.toMatch(/\$\{\{\s*secrets\.|^\s+environment:/m);
    expect(workflow).toContain('persist-credentials: false');
    for (const [, ref] of workflow.matchAll(/uses: [\w./-]+@(\S+)/g)) expect(ref).toMatch(/^[0-9a-f]{40}$/);
    const lines = workflow.split('\n');
    lines.forEach((line, index) => {
      const key = /^(\s*(?:-\s+)?)run:(.*)$/.exec(line);
      if (!key) return;
      const script = [key[2]];
      for (const next of lines.slice(index + 1)) {
        if (next.trim() && next.search(/\S/) <= key[1].length) break;
        script.push(next);
      }
      expect(script.join('\n')).not.toContain('${{');
    });
  });

  it('uploads what it drew, then fails on a missing font or a layout problem', () => {
    const preview = workflow.slice(workflow.indexOf('\n  preview:\n'));
    const step = (name: string) => preview.indexOf(`- name: ${name}\n`);
    // Every step runs with or without the font, so the pages are drawn in the fallback.
    expect(preview).not.toContain('steps.font.outputs.have ==');
    expect(preview).toContain('--word-copy --word-font "$WORD_FONT"');
    expect(preview).toContain('|| status=$?');
    // The job fails in its last step, after the upload and the summary.
    const fail = preview.slice(step('Fail on a missing font or a layout problem'));
    expect(step('Upload the pages')).toBeLessThan(step('Link the pages in the run summary'));
    expect(step('Link the pages in the run summary')).toBeLessThan(step('Fail on a missing font or a layout problem'));
    expect(fail).toMatch(/^- name: Fail on a missing font or a layout problem\n\s+if: \$\{\{ !cancelled\(\) \}\}/);
    expect(fail).toContain('::error::$WORD_FONT not found on this runner; pages drawn with $FALLBACK. Fix the job.');
    expect(fail).toContain('::error::The $WORD_FONT preview found layout problems');
    expect(fail).toContain('exit "$failed"');
    expect(preview).toContain('**$WORD_FONT not found on this runner; pages drawn with $FALLBACK. Fix the job.**');
    expect(preview).toContain('[Download the $WORD_FONT page images]($ARTIFACT_URL)');
    expect(workflow).toContain('name: printed-bulletin-preview-songti-tc');
    expect(workflow.match(/^\s+path: .*/gm)).toEqual(['          path: ${{ runner.temp }}/printed-bulletin-songti-tc/']);
    // Apple's font stays on the Mac: nothing copies a font file anywhere.
    expect(workflow).not.toMatch(/\b(cp|mv|ditto|tar|zip)\b[^\n]*(Fonts|\.tt[cf]|\.otf)/);
  });

  it('checks for the Word copy’s own Chinese font', () => {
    const source = readAppsScript(join(__dirname, '..', 'google-apps-script'));
    const font = /^\s+WORD_FONT: (.+)$/m.exec(workflow)![1];
    expect(font).toBe(buildVariant(source, VARIANTS[0]).wordCopy.chineseFont);
  });

  it('is in the bulletin docs and the list of checks', () => {
    expect(repoFile('docs/operations/bulletin-automation.md')).toContain('### Songti TC preview');
    expect(repoFile('docs/CONTRIBUTING.md')).toContain('### `Printed Bulletin Songti Preview` (`.github/workflows/printed-bulletin-songti-preview.yml`)');
  });
});
