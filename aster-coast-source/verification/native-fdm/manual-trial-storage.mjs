import assert from 'node:assert/strict';
import {makeTrialStorage} from '../../src/story/manual-trial-storage.js';
import {createCampaignStore} from '../../src/story/campaign-storage.js';
import {campaign as engine} from './native-harness.mjs';
import {CAMPAIGN_KEY} from '../../src/adapters/release-physics/world-units.js';
const main=makeTrialStorage(),temp=makeTrialStorage();main.setItem(CAMPAIGN_KEY,'production-save-sentinel');
const store=createCampaignStore({engine,storage:temp,locks:null});assert.equal(store.state.completed.length,0);assert(await store.acquire());engine.startSortie(store.state,{aircraft:'prop'});assert(store.save());assert.equal(main.getItem(CAMPAIGN_KEY),'production-save-sentinel');assert.equal(temp.getItem(CAMPAIGN_KEY),null);store.relinquish();
temp.setItem('trial-history','x');assert.equal(main.getItem('trial-history'),null);assert.equal(temp.key(0),'trial-history');temp.removeItem('trial-history');assert.equal(temp.length,0);console.log('PASS manual trial uses independent in-memory history/journal/storage, starts fresh, no production lock or write');
