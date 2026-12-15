import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { openDemoDatabase } from '../src/demo-db.js';

const ids = {
    arena: '41000000-0000-0000-0000-000000000001',
    brama: '41000000-0000-0000-0000-000000000002',
    ganok: '41000000-0000-0000-0000-000000000003',
    delta: '41000000-0000-0000-0000-000000000004',
    archive: '41000000-0000-0000-0000-000000000005',
    missing: '41000000-0000-0000-0000-999999999999',
    rpg: '42000000-0000-0000-0000-000000000001',
    strategy: '42000000-0000-0000-0000-000000000002',
    pc: '43000000-0000-0000-0000-000000000001',
    playstation: '43000000-0000-0000-0000-000000000002',
};
let db, server, base;
const serverErrors = [];

before(async () => {
    db = await openDemoDatabase();
    server = createApp(db, { logger: { error: error => serverErrors.push(error) } }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
    if (server?.listening) await new Promise((resolve, reject) =>
        server.close(error => error ? reject(error) : resolve()));
    if (db) await db.close();
    assert.deepEqual(serverErrors, [], 'server must not log hidden application errors');
});
async function request(path, status = 200, options) {
    const response = await fetch(base + path, options);
    const payload = await response.json();
    assert.equal(response.status, status, JSON.stringify(payload));
    assert.match(response.headers.get('content-type'), /^application\/json/);
    return payload;
}
const pathFor = id => '/api/games/' + id;
function games(params = []) {
    return '/api/games?' + new URLSearchParams(params);
}

test('default catalogue has 12 cards, Ukrainian name order, and no archived games', async () => {
    const one = await request('/api/games');
    assert.deepEqual({page: one.page, pages: one.totalPages, total: one.total}, {page: 1, pages: 2, total: 15});
    assert.equal(one.pageSize, 12);
    assert.equal(one.items.length, 12);
    assert.deepEqual(one.items.slice(0,4).map(x=>x.title), ['Арена','Брама','Ґанок','Дельта']);
    const two = await request('/api/games?page=2');
    assert.equal(two.items.length, 3);
    const all = [...one.items, ...two.items];
    assert.equal(new Set(all.map(x=>x.id)).size, 15);
    assert.ok(all.every(x=>x.id !== ids.archive));
});

test('an out-of-range page and a search without matches return empty results', async () => {
    const emptyPage = await request('/api/games?page=9');
    assert.deepEqual(emptyPage.items, []);
    assert.equal(emptyPage.total, 15);
    assert.deepEqual(await request('/api/games?q=nonexistent'), {
        items: [], page: 1, pageSize: 12, total: 0, totalPages: 0,
    });
});

test('the search is case-insensitive, partial, and treats percent as a literal', async () => {
    assert.deepEqual((await request(games([['q','  БРАМ  ']]))).items.map(x=>x.id), [ids.brama]);
    assert.deepEqual((await request(games([['q','%']]))).items.map(x=>x.title), ['Знак %']);
    assert.equal((await request(games([['q','Таємний']]))).total, 0);
});

test('all genres, any platform, and year/search filters are combined', async () => {
    const params = [['genre', ids.rpg], ['genre', ids.strategy], ['platform', ids.pc],
                    ['platform', ids.playstation], ['year','2024']];
    assert.deepEqual((await request(games(params))).items.map(x=>x.id), [ids.arena,ids.ganok]);
    assert.deepEqual((await request(games([...params, ['q','АРЕН']]))).items.map(x=>x.id), [ids.arena]);
    assert.deepEqual((await request(games([...params,['genre', ids.rpg]]))).items.map(x=>x.id), [ids.arena,ids.ganok]);
    assert.deepEqual((await request(games(params.filter(x=>x[1]!==ids.pc)))).items.map(x=>x.id), [ids.ganok]);
});

test('filters include only active lookup choices and years of public games', async () => {
    const result = await request('/api/catalog/filters');
    assert.deepEqual(new Set(result.genres.map(x=>x.id)), new Set([ids.rpg,ids.strategy]));
    assert.deepEqual(new Set(result.platforms.map(x=>x.id)), new Set([ids.pc,ids.playstation]));
    assert.deepEqual(result.years, [2024,2023,2021]);
});

test('year sort is newest first and rating sorts by exact average before rounding', async () => {
    const year = await request('/api/games?sort=year');
    assert.deepEqual(year.items.slice(0,3).map(x=>x.id), [ids.arena,ids.brama,ids.ganok]);
    assert.ok(year.items.every((x,i,a)=>i===0 || x.releaseYear <= a[i-1].releaseYear));
    const sorted = await request('/api/games?sort=rating');
    assert.deepEqual(sorted.items.slice(0,3).map(x=>x.id), [ids.ganok,ids.brama,ids.arena]);
    assert.deepEqual(sorted.items.slice(0,2).map(x=>x.rating), [{average:84,count:5},{average:84,count:5}]);
    assert.ok(sorted.items.slice(3).every(x=>x.rating.average===null));
    assert.deepEqual(sorted.items.find(x=>x.id===ids.delta).rating, {average:null,count:4});
});

test('details include media and store links, count criteria independently, and include zero', async () => {
    const game = await request(pathFor(ids.arena));
    assert.equal(game.archived,false);
    assert.deepEqual(game.platforms[0].stores.map(x=>x.store), ['epic','steam']);
    assert.deepEqual(game.media.map(x=>x.type), ['screenshot','trailer']);
    assert.deepEqual(game.rating, {average:73,count:12});
    assert.equal(game.reviewCount,12);
    assert.deepEqual(game.criteria.story,{average:null,count:4});
    assert.deepEqual(game.criteria.gameplay,{average:72,count:5});
    assert.deepEqual(game.criteria.graphics,{average:null,count:0});
});

test('archive stays readable by id with flags, while missing games return 404', async () => {
    const archived = await request(pathFor(ids.archive));
    assert.equal(archived.archived,true);
    assert.equal(archived.reviewCount,1);
    assert.equal((await request(pathFor(ids.archive)+'/reviews')).items.length,1);
    assert.equal((await request(pathFor(ids.missing),404)).error.code,'game_not_found');
    assert.equal((await request(pathFor(ids.missing)+'/reviews',404)).error.code,'game_not_found');
});

test('reviews paginate 10 newest first and exclude hidden, pending and deleted content', async () => {
    const first = await request(pathFor(ids.arena)+'/reviews');
    const last = await request(pathFor(ids.arena)+'/reviews?page=2');
    assert.deepEqual([first.pageSize,first.total,first.totalPages,first.items.length,last.items.length], [10,12,2,10,2]);
    const items = [...first.items,...last.items];
    assert.deepEqual(items.map(x=>x.body), Array.from({length:12},(_,i)=>'Видимий відгук '+(12-i)));
    assert.equal(items.at(-1).overallScore,0);
    assert.equal(items.at(-1).scores.gameplay,0);
    assert.equal(JSON.stringify(items).includes('PRIVATE_'),false);
    assert.deepEqual((await request(pathFor(ids.arena)+'/reviews?page=5')).items, []);
});

test('blocked author keeps their public review but private display details never leak', async () => {
    const {items:[review]} = await request(pathFor(ids.arena)+'/reviews');
    assert.deepEqual(review.author,{
        id: '45000000-0000-0000-0000-000000000012',
        nickname: 'Заблокований користувач',
        avatarPath: null,
        isBlocked: true,
    });
    for (const key of ['auth_user_id','role','block_reason','moderation_state','deleted_by_author_at']) {
        assert.equal(JSON.stringify(review).includes(key),false);
    }
});

test('malformed filters, pagination and IDs return JSON 400', async () => {
    for (const path of ['/api/games?page=0','/api/games?page=1.2','/api/games?page=1&page=2',
        '/api/games?sort=price','/api/games?year=-3','/api/games?genre=RPG',
        '/api/games?platform%5B%5D='+ids.pc,'/api/games?unknown=1','/api/games?q=%00',
        '/api/games/not-a-uuid','/api/games/%E0%A4%A', pathFor(ids.arena)+'/reviews?page=0']) {
        assert.match((await request(path,400)).error.code,/^invalid_/);
    }
});

test('no public write routes were added', async () => {
    assert.equal((await request('/api/games',404,{method:'POST'})).error.code,'route_not_found');
});
