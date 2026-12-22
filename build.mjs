import fs from 'node:fs'
import assert from 'node:assert/strict'
const get=f=>fs.readFileSync('src/'+f,'utf8')
const deck=get('deck.txt').trim().split('\n').map(line=>line.split('|'))
assert.equal(deck.length,1050)
assert.equal(new Set(deck.map(row=>row[0])).size,deck.length)
for(const [w,pos,phon,def,a,b] of deck){
  assert(phon && def && ['n','adj','adv','v'].includes(pos) && a!==b,w)
  assert([a,b].every(sentence=>new RegExp('\\b'+w+'\\b','i').test(sentence)),w)
}
const js=['schedule.js','art.js','sync.js','app.js'].map(get).join('\n')
const combined=`'use strict';
const deck=${JSON.stringify(deck)},icons=${get('icons.json')};
${js}`
new Function(combined)
const html=get('layout.html').replace('/*STYLES*/',()=>get('style.css')).replace('/*BUNDLE*/',()=>combined).replace('/*ATTRIBUTION*/',()=>get('lucide-LICENSE.txt'))
fs.mkdirSync('dist',{recursive:true})
fs.writeFileSync('dist/index.html',html)
console.log(deck.length,'words,', Buffer.byteLength(html),'bytes')
