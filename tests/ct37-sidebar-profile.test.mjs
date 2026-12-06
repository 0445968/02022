import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newsroomProfileLabel} from '../lib/permissions/newsroom-profile-label.ts';
test('sidebar greets first name and displays server-provided localized staff roles',()=>{
 const profile={name:'Private Name',isEditor:true,isAuthor:true};
 assert.deepEqual(newsroomProfileLabel({locale:'en',staffName:'  Ana María López ',staffRoles:'Owner · Editor',profile}),{name:'Ana María López',greeting:'Hi, Ana',role:'Owner · Editor'});
 assert.deepEqual(newsroomProfileLabel({locale:'es',staffName:'José Pérez',staffRoles:'Propietario',profile}),{name:'José Pérez',greeting:'Hola, José',role:'Propietario'});
});
test('missing staff fields use internal name and known legacy role without an email fallback',()=>{
 assert.deepEqual(newsroomProfileLabel({locale:'en',profile:{name:'Sam Lee',isEditor:false,isAuthor:true}}),{name:'Sam Lee',greeting:'Hi, Sam',role:'Author'});
 assert.deepEqual(newsroomProfileLabel({locale:'en',profile:null}),{name:'My account',greeting:'Hi',role:'Staff member'});
});
test('sidebar renders greeting and role while keeping full account menu name and Solar list export',()=>{
 const sidebar=readFileSync(new URL('../components/editorial/newsroom-sidebar.tsx',import.meta.url),'utf8');
 assert.match(sidebar,/data-sidebar-greeting[^>]*>\{greeting\}/);
 assert.match(sidebar,/data-sidebar-role[^>]*>\{role\}/);
 assert.doesNotMatch(sidebar,/user\.email/);
 assert.match(sidebar,/\{name\}<\/p>/);
 const solar=readFileSync(new URL('../components/icons/solar-icons.tsx',import.meta.url),'utf8');
 assert.match(solar,/export const List=Menu;/);
});
