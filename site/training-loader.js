(function(g){
'use strict';
const registry=Object.freeze({
 sandRidge:['sand-ridge.js','PetalSandRidge'],
 shoal:['shoal-trial.js','PetalShoalTrial'],
 orderShield:['order-shield.js','PetalOrderShield'],
 tideMirror:['tide-mirror.js','PetalTideMirror'],
 nestRelay:['nest-relay.js','PetalNestRelay'],
 iceShelf:['ice-shelf.js','PetalIceShelf'],
 spiderLines:['spider-lines.js','PetalSpiderLines'],
 sandRotor:['sand-rotor.js','PetalSandRotor'],
 moonBeat:['moon-beat.js','PetalMoonBeat'],
 dewCore:['dew-core.js','PetalDewCore'],
 bossRetreat:['boss-retreat.js','PetalBossRetreat'],
 orbitRiposte:['orbit-riposte.js','PetalOrbitRiposte'],
 threadIntercept:['thread-intercept.js','PetalThreadIntercept'],
 arcGround:['arc-ground.js','PetalArcGround'],
 lineSuppression:['line-suppression.js','PetalLineSuppression'],
 lilyCrossing:['lily-crossing.js','PetalLilyCrossing'],
 currentKnot:['current-knot.js','PetalCurrentKnot'],
 counterTide:['counter-tide.js','PetalCounterTide'],
 feintReversal:['feint-reversal.js','PetalFeintReversal'],
 duskTrack:['dusk-track.js','PetalDuskTrack'],nativeWaterline:['native-waterline.js','PetalNativeWaterline'],publicCraft:['public-craft.js','PetalPublicCraft'],neutralSurvey:['neutral-survey.js','PetalNeutralSurvey'],timedSalvage:['timed-salvage.js','PetalTimedSalvage'],
 customRange:['custom-range.js','PetalCustomRange'],tideSamples:['tide-samples.js','PetalTideSamples'],
 roleShifts:['role-shifts.js','PetalRoleShifts'],guardDeck:['guard-deck.js','PetalGuardDeck'],bridgeLure:['bridge-lure.js','PetalBridgeLure'],pairExhibit:['pair-exhibit.js','PetalPairExhibit'],sampleLoan:['sample-loan.js','PetalSampleLoan'],commissionSwap:['mutual-commission.js','PetalMutualCommission'],localCoop:['local-coop.js','PetalLocalCoop'],tideRelay:['tide-relay.js','PetalTideRelay'],tailPatrol:['tail-patrol.js','PetalTailPatrol'],refugeShelters:['refuge-shelters.js','PetalRefugeShelters'],petalFragment:['petal-fragment.js','PetalFragment'],delayMark:['delay-mark.js','PetalDelayMark'],replantSlope:['replant-slope.js','PetalReplantSlope'],crackSeal:['crack-seal.js','PetalCrackSeal'],sunProjection:['sun-projection.js','PetalSunProjection'],sporeScreen:['spore-screen.js','PetalSporeScreen'],snowShelter:['snow-shelter.js','PetalSnowShelter'],seedEscort:['seed-escort.js','PetalSeedEscort'],pollenTorches:['pollen-torches.js','PetalPollenTorches'],ravineHaul:['ravine-haul.js','PetalRavineHaul'],mycelium:['mycelium.js','PetalMycelium'],routeRest:['route-rest.js','PetalRouteRest'],routeRestResume:['route-rest.js','PetalRouteRest'],commonProvisions:['common-provisions.js','PetalCommonProvisions'],endgameChoice:['endgame-choice.js','PetalEndgameChoice'],ceilingExit:['ceiling-exit.js','PetalCeilingExit'],windVane:['wind-vane.js','PetalWindVane'],rainShell:['rain-shell.js','PetalRainShell'],shieldRelay:['shield-relay.js','PetalShieldRelay'],routeEcho:['route-echo.js','PetalRouteEcho'],doubleKey:['double-key.js','PetalDoubleKey'],lampScreen:['lamp-screen.js','PetalLampScreen'],scentTrail:['scent-trail.js','PetalScentTrail'],airPockets:['air-pockets.js','PetalAirPockets'],returnBeacon:['return-beacon.js','PetalReturnBeacon'],iceProbe:['ice-probe.js','PetalIceProbe'],witnessCrosscheck:['witness-crosscheck.js','PetalWitnessCrosscheck'],reflectMirrors:['reflect-mirrors.js','PetalReflectMirrors'],weeklyLimits:['weekly-limits.js','PetalWeeklyLimits'],soundMarkers:['sound-markers.js','PetalSoundMarkers'],actionBudget:['action-budget.js','PetalActionBudget'],fallbackContract:['fallback-contract.js','PetalFallbackContract'],strawLure:['straw-lure.js','PetalStrawLure'],pollenShares:['pollen-shares.js','PetalPollenShares'],supplyStops:['supply-stops.js','PetalSupplyStops'],weatherLink:['weather-link.js','PetalWeatherLink'],
 counterpick:['counterpick.js','PetalCounterpick'],hotSlot:['hot-slot.js','PetalHotSlot'],tetherEscape:['tether-escape.js','PetalTetherEscape'],
 gearlessScout:['gearless-scout.js','PetalGearlessScout']
});
const pending=new Map();
function modeKey(mode,options){
 if(mode==='blacktide'&&options?.sequence===true)return 'orderShield';
 if(mode==='tideLab'&&['ward','ring'].includes(options?.weeklyMode))return 'weeklyLimits';
 if(mode==='tideLab'&&options?.sampleMode===true&&options?.intent!=='face')return 'tideSamples';
 return Object.hasOwn(registry,mode)?mode:null;
}
function ensure(mode,options){
 const key=modeKey(mode,options);if(!key)return Promise.resolve(true);
 const pair=registry[key];if(g[pair[1]])return Promise.resolve(true);
 if(pending.has(key))return pending.get(key);
 const node=document.createElement('script'),version=g.PetalUI?.buildIdentity()?.version||'2.0.0';
 node.async=true;node.src=pair[0]+'?v='+encodeURIComponent(version);node.dataset.trainingOnDemand=key;
 let settle;
 const result=new Promise(resolve=>{settle=resolve;});
 pending.set(key,result);
 const timer=setTimeout(()=>finish(false),7500);
 function finish(ok){
  if(pending.get(key)!==result)return;
  clearTimeout(timer);node.onload=node.onerror=null;pending.delete(key);
  if(!ok)node.remove();
  settle(ok);
 }
 node.onload=()=>finish(!!g[pair[1]]);
 node.onerror=()=>finish(false);
 document.head.append(node);
 return result;
}
g.PetalTrainingLoader=Object.freeze({ensure,modeKey});
})(globalThis);
