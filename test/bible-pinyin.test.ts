import {
  getBiblePinyinLines,
  isChineseBibleTranslation,
} from '@/services/BiblePinyinService';
import { normalizeFetchBibleText } from '@/services/BibleService';

describe('Bible pinyin generation', () => {
  const reading = (text: string) =>
    getBiblePinyinLines(text)
      .map((line) => line.map((token) => token.pinyin ?? token.text).join(' '))
      .join('\n');

  it('generates tone-marked pinyin for simplified Chinese', () => {
    expect(reading('神爱世人。')).toBe('shén ài shì rén');
  });

  it('normalizes traditional text before resolving contextual readings', () => {
    expect(reading('我們的長子跟隨參孫。')).toBe('wǒ men de zhǎng zǐ gēn suí shēn sūn');
  });

  it('corrects the characters pinyin-pro misreads, by the words around them (#935)', () => {
    // From 1 Samuel 4:18, where it takes 的士 for a taxi (dī shì), Psalm 17:4,
    // Luke 14:25, 1 Corinthians 1:26 and Leviticus 21:10.
    expect(reading('以利作以色列的士師四十年')).toContain('yǐ sè liè de shì shī sì shí nián');
    expect(reading('論到人的行為、我藉著')).toContain('rén de xíng wéi');
    expect(reading('有極多的人和耶穌同行．')).toContain('yē sū tóng xíng');
    expect(reading('弟兄們哪、')).toBe('dì xiong men na');
    expect(reading('頭上倒了膏油')).toBe('tóu shàng dào le gāo yóu');
    // The same in both scripts.
    expect(reading('论到人的行为、我借着')).toBe(reading('論到人的行為、我藉著'));
  });

  it('only enables pinyin for Chinese primary translations', () => {
    expect(isChineseBibleTranslation('cmn_cuv')).toBe(true);
    expect(isChineseBibleTranslation('cmn_cu1')).toBe(true);
    expect(isChineseBibleTranslation('BSB')).toBe(false);
  });

  it('keeps each traditional character aligned with its pinyin and its line', () => {
    expect(getBiblePinyinLines('我們\n長子')).toEqual([
      [
        { text: '我', pinyin: 'wǒ' },
        { text: '們', pinyin: 'men' },
      ],
      [
        { text: '長', pinyin: 'zhǎng' },
        { text: '子', pinyin: 'zǐ' },
      ],
    ]);
  });

  it('binds Selah parentheses without shifting pinyin off its characters', () => {
    expect(getBiblePinyinLines('（細拉）')).toEqual([
      [
        { text: '細', pinyin: 'xì', prefix: '（' },
        { text: '拉', pinyin: 'lā', suffix: '）' },
      ],
    ]);
  });

  it('keeps CUVS Genesis 1:1 pinyin aligned after its ideographic space', () => {
    const sourceText = '起初，\u3000神创造天地。';
    const normalizedText = normalizeFetchBibleText(sourceText);

    expect(normalizedText).toBe('起初， 神创造天地。');
    expect(getBiblePinyinLines(normalizedText)).toEqual([
      [
        { text: '起', pinyin: 'qǐ' },
        { text: '初', pinyin: 'chū', suffix: '，' },
        { text: ' ' },
        { text: '神', pinyin: 'shén' },
        { text: '创', pinyin: 'chuàng' },
        { text: '造', pinyin: 'zào' },
        { text: '天', pinyin: 'tiān' },
        { text: '地', pinyin: 'dì', suffix: '。' },
      ],
    ]);
  });

  it('keeps pinyin aligned across Chinese quotes and varied punctuation', () => {
    expect(getBiblePinyinLines('“神说：\u3000「要有光！」”……')).toEqual([
      [
        { text: '神', pinyin: 'shén', prefix: '“' },
        { text: '说', pinyin: 'shuō', suffix: '：' },
        { text: '\u3000' },
        { text: '要', pinyin: 'yào', prefix: '「' },
        { text: '有', pinyin: 'yǒu' },
        { text: '光', pinyin: 'guāng', suffix: '！」”……' },
      ],
    ]);
  });

  it('binds unlisted Unicode punctuation without consuming a pinyin slot', () => {
    expect(getBiblePinyinLines('神——爱；世人。')).toEqual([
      [
        { text: '神', pinyin: 'shén', suffix: '——' },
        { text: '爱', pinyin: 'ài', suffix: '；' },
        { text: '世', pinyin: 'shì' },
        { text: '人', pinyin: 'rén', suffix: '。' },
      ],
    ]);
  });
});
