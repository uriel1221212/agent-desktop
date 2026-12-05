(function (root) {
  'use strict';

  function readAttrs(text) {
    const attrs = {};
    const re = /([\w-]+)="([^"]*)"/g;
    let m;
    while ((m = re.exec(text))) attrs[m[1].toLowerCase()] = m[2];
    return attrs;
  }

  function splitInfo(line) {
    const body = line.slice(line.indexOf(':') + 1);
    let inQuote = false;
    for (let i = 0; i < body.length; i++) {
      const c = body[i];
      if (c === '"') inQuote = !inQuote;
      else if (c === ',' && !inQuote) return [body.slice(0, i), body.slice(i + 1).trim()];
    }
    return [body, ''];
  }

  function cleanName(raw) {
    const tags = [];
    const name = raw
      .replace(/\s*[\[(]([^\])]*)[\])]/g, (_, t) => { tags.push(t.trim()); return ''; })
      .trim();
    return { name: name || raw.trim(), tags: tags.filter(Boolean) };
  }

  function parseM3U(text) {
    const channels = [];
    const seen = new Set();
    let pending = null;
    const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith('#EXTINF')) {
        const [attrText, title] = splitInfo(line);
        const attrs = readAttrs(attrText);
        const { name, tags } = cleanName(title || attrs['tvg-name'] || 'Canal');
        const group = (attrs['group-title'] || '').split(';')[0].trim() || 'General';
        pending = { name, tags, group, logo: attrs['tvg-logo'] || '', id: attrs['tvg-id'] || '' };
        continue;
      }
      if (line.startsWith('#EXTGRP:') && pending) {
        pending.group = line.slice(8).trim() || pending.group;
        continue;
      }
      if (line.startsWith('#')) continue;
      if (!/^(https?|rtmp|rtsp):\/\//i.test(line)) { pending = null; continue; }
      const ch = pending || { name: line.split('/').pop() || 'Canal', tags: [], group: 'General', logo: '', id: '' };
      ch.url = line;
      pending = null;
      if (seen.has(ch.url)) continue;
      seen.add(ch.url);
      channels.push(ch);
    }
    return channels;
  }

  root.parseM3U = parseM3U;
  if (typeof module !== 'undefined' && module.exports) module.exports = { parseM3U };
})(typeof window !== 'undefined' ? window : globalThis);
