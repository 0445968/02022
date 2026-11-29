import test from 'node:test';
import assert from 'node:assert/strict';
import {parseVisitors,parseArticleRanks,articleSlug} from '../lib/permissions/newsroom-analytics-contract.ts';
test('visitor count rejects malformed provider data and accepts genuine zero',()=>{
 assert.equal(parseVisitors({version:1,data:{visitors:0,pageviews:0}}),0);
 assert.equal(parseVisitors({version:1,data:{visitors:13,pageviews:20}}),13);
 for(const raw of [null,{version:1,data:{visitors:9,pageviews:1}},{version:1,data:{visitors:'12',pageviews:20}}])assert.equal(parseVisitors(raw),null);
});
test('only public article routes qualify; bilingual page views merge, no Others or secret query strings',()=>{
 assert.equal(articleSlug('/es/article/historia'), 'historia');
 for(const path of ['/newsroom/stories','/en/auth/sign-in','/en/article/foo?token=abc','/en/article/%2fsecret','/en/article/..','/en/article/a/b'])assert.equal(articleSlug(path),null);
 assert.deepEqual(parseArticleRanks({version:1,data:[
 {requestPath:'/en/article/story',pageviews:11,visitors:8},
 {requestPath:'/es/article/story',pageviews:12,visitors:9},
 {requestPath:'/en/article/another',pageviews:20,visitors:10},
 {requestPath:'Others',pageviews:100,visitors:99},
 {requestPath:'/newsroom',pageviews:1000,visitors:500}
 ]}),[{slug:'story',pageviews:23},{slug:'another',pageviews:20}]);
 assert.equal(parseArticleRanks({version:1,data:[{requestPath:'/en/article/story',pageviews:-1,visitors:0}]}),null);
});
