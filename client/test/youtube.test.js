import assert from 'node:assert/strict';
import { test } from 'node:test';
import { youtubeEmbed } from '../src/youtube.js';

test('short and watch URLs produce the same privacy-enhanced trailer embed', () => {
    const target = 'https://www.youtube-nocookie.com/embed/mZfcz9XtYVQ?autoplay=1&playsinline=1&rel=0';
    assert.equal(youtubeEmbed('https://youtu.be/mZfcz9XtYVQ'), target);
    assert.equal(youtubeEmbed('https://www.youtube.com/watch?v=mZfcz9XtYVQ&t=20s'), target);
});
test('unsafe origins, duplicate IDs and malformed paths cannot become iframes', () => {
    for (const input of ['https://youtu.be.evil.test/mZfcz9XtYVQ','http://youtu.be/mZfcz9XtYVQ',
        'https://user@youtu.be/mZfcz9XtYVQ','https://youtu.be:5000/mZfcz9XtYVQ',
        'https://youtu.be/mZfcz9XtYVQ/extra','https://www.youtube.com/watch?v=mZfcz9XtYVQ&v=other',
        'javascript:alert(1)', null]) assert.equal(youtubeEmbed(input), null);
});
