import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filledReviewScores, request, safeReturn } from '../src/services.js';
test('review sign-in returns to the local game, never an external origin', () => {
    const game='/games/c1736001-ea4d-4c64-9383-dab2c3c9d114';
    assert.equal(safeReturn(game),game);
    assert.equal(safeReturn(game+'/review/new'),game+'/review/new');
    assert.equal(safeReturn(game+'?reviewsPage=2'),game+'?reviewsPage=2');
    assert.equal(safeReturn('/games/another-site'),'/');
    assert.equal(safeReturn('//example.com'+game),'/');
});

test('review submission sends explicit zero and omits unset score fields', async () => {
    const payload={body:'Текст',overallScore:0,scores:{story:0}};
    const result=await request('/api/games/id/reviews',{token:'token',payload,fetcher: async(path, options) => {
        assert.equal(path,'/api/games/id/reviews');
        assert.equal(options.method,'POST');
        assert.equal(options.headers.Authorization,'Bearer token');
        assert.deepEqual(JSON.parse(options.body),payload);
        return Response.json({id:'review'},{status:201});
    }});
    assert.deepEqual(result,{id:'review'});
});
test('individual criteria show explicit zero and skip unused scores', () => {
    const labels={story:'Сюжет',gameplay:'Геймплей',graphics:'Графіка'};
    assert.deepEqual(filledReviewScores({story:null,gameplay:0,graphics:98},labels),[
        {key:'gameplay',label:'Геймплей',value:0},{key:'graphics',label:'Графіка',value:98}
    ]);
    assert.deepEqual(filledReviewScores(null,labels),[]);
});
