const test = require('node:test');
const assert = require('node:assert');
const { parseM3U } = require('../web/m3u.js');

test('reads name, logo, group and tags from EXTINF', () => {
  const [ch] = parseM3U('#EXTM3U\n#EXTINF:-1 tvg-id="x.mx" tvg-logo="https://a/logo.png" group-title="News;General",Canal Uno (720p) [Geo-blocked]\nhttps://a/live.m3u8\n');
  assert.deepStrictEqual(ch, { name: 'Canal Uno', tags: ['720p', 'Geo-blocked'], group: 'News', logo: 'https://a/logo.png', id: 'x.mx', url: 'https://a/live.m3u8' });
});

test('keeps commas in the title and ignores commas inside attributes', () => {
  const [ch] = parseM3U('#EXTINF:-1 group-title="A, B",Noticias, edición noche\nhttp://a/1.m3u8');
  assert.strictEqual(ch.name, 'Noticias, edición noche');
  assert.strictEqual(ch.group, 'A, B');
});

test('skips option lines, drops duplicates and non-stream lines', () => {
  const list = [
    '#EXTM3U', '#EXTINF:-1,Uno', '#EXTVLCOPT:http-user-agent=Foo', 'https://a/1.m3u8',
    '#EXTINF:-1,Uno otra vez', 'https://a/1.m3u8',
    '#EXTINF:-1,Roto', 'not a url',
    '#EXTINF:-1,Dos', '#EXTGRP:Deportes', 'https://a/2.m3u8'
  ].join('\r\n');
  const chans = parseM3U(list);
  assert.deepStrictEqual(chans.map((c) => c.name), ['Uno', 'Dos']);
  assert.strictEqual(chans[1].group, 'Deportes');
});

test('accepts a bare URL list and empty input', () => {
  assert.strictEqual(parseM3U('https://a/b/canal.m3u8')[0].name, 'canal.m3u8');
  assert.deepStrictEqual(parseM3U(''), []);
  assert.deepStrictEqual(parseM3U(null), []);
});
