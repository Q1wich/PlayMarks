export function youtubeEmbed(value) {
    if (typeof value !== 'string') return null;
    try {
        const url = new URL(value);
        if (url.protocol !== 'https:' || url.port || url.username || url.password) return null;
        let id = null;
        if (url.hostname === 'youtu.be') {
            id = /^\/([A-Za-z0-9_-]{11})\/?$/.exec(url.pathname)?.[1];
        } else if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)) {
            if (url.pathname === '/watch' && url.searchParams.getAll('v').length === 1) id = url.searchParams.get('v');
            else id = /^\/(?:embed|shorts)\/([A-Za-z0-9_-]{11})\/?$/.exec(url.pathname)?.[1];
        }
        if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
        return 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&playsinline=1&rel=0';
    } catch { return null; }
}
