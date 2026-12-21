/// <reference types="vite/client" />
import { Capacitor } from '@capacitor/core';

const ios = Capacitor.getPlatform() === 'ios';
const nativeUnit = import.meta.env.VITE_IOS_REWARDED_UNIT || (import.meta.env.DEV ? 'ca-app-pub-3940256099942544/1712485313' : '');
const webUnit = import.meta.env.VITE_WEB_REWARDED_SLOT || (import.meta.env.DEV ? '/22639388115/rewarded_web_example' : '');
export const rewardAdsConfigured = Boolean(ios ? nativeUnit : webUnit);
export let privacyOptionsRequired = false;
let nativeReady = false;

export async function showAdPrivacyOptions() {
  const { AdMob } = await import('@capacitor-community/admob');
  await AdMob.showPrivacyOptionsForm();
}

async function showNative(): Promise<boolean> {
  const { AdMob } = await import('@capacitor-community/admob');
  let consent = await AdMob.requestConsentInfo();
  if (consent.status === 'REQUIRED' && consent.isConsentFormAvailable) consent = await AdMob.showConsentForm();
  privacyOptionsRequired = consent.privacyOptionsRequirementStatus === 'REQUIRED';
  if (!consent.canRequestAds) throw Error('consent unavailable');
  if (!nativeReady) {
    await AdMob.initialize();
    nativeReady = true;
  }
  await AdMob.prepareRewardVideoAd({ adId: nativeUnit, npa: true });
  try {
    const reward = await AdMob.showRewardVideoAd();
    return reward.amount > 0;
  } catch (error) {
    if ((error as {code?: string}).code === 'REWARDED_AD_CANCELLED') return false;
    throw error;
  }
}

let tagReady: Promise<void> | undefined;
function loadTag(): Promise<void> {
  if (!tagReady) tagReady = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => { clearTimeout(timer); script.remove(); reject(Error('ad service unavailable')); };
    const timer = window.setTimeout(fail, 12000);
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = 'https://pagead2.googlesyndication.com/tag/js/gpt.js';
    script.onerror = fail;
    script.onload = () => {
      if (!window.googletag) return fail();
      window.googletag.cmd.push(() => { clearTimeout(timer); resolve(); });
    };
    document.head.append(script);
  }).catch(err => { tagReady = undefined; throw err; });
  return tagReady;
}

async function showWeb(): Promise<boolean> {
  await loadTag();
  const ads = googletag.pubads();
  ads.setPrivacySettings({ limitedAds: true });
  const slot = googletag.defineOutOfPageSlot(webUnit, googletag.enums.OutOfPageFormat.REWARDED);
  if (!slot) throw Error('rewarded ads unavailable');
  slot.addService(ads);
  return new Promise((resolve, reject) => {
    let granted = false;
    const finish = (error?: Error) => {
      clearTimeout(timer);
      ads.removeEventListener('rewardedSlotReady', ready);
      ads.removeEventListener('rewardedSlotGranted', grant);
      ads.removeEventListener('rewardedSlotClosed', close);
      ads.removeEventListener('slotRenderEnded', rendered);
      googletag.destroySlots([slot]);
      if (error) reject(error);
      else resolve(granted);
    };
    const ready = (e: googletag.events.RewardedSlotReadyEvent) => {
      if (e.slot !== slot) return;
      if (!e.makeRewardedVisible()) return finish(Error('presentation failed'));
      clearTimeout(timer);
    };
    const grant = (e: googletag.events.RewardedSlotGrantedEvent) => { if (e.slot === slot) granted = true; };
    const close = (e: googletag.events.RewardedSlotClosedEvent) => { if (e.slot === slot) finish(); };
    const rendered = (e: googletag.events.SlotRenderEndedEvent) => {
      if (e.slot === slot && e.isEmpty) finish(Error('no ad'));
    };
    const timer = window.setTimeout(() => finish(Error('ad load timeout')), 15000);
    ads.addEventListener('rewardedSlotReady', ready);
    ads.addEventListener('rewardedSlotGranted', grant);
    ads.addEventListener('rewardedSlotClosed', close);
    ads.addEventListener('slotRenderEnded', rendered);
    googletag.enableServices();
    googletag.display(slot);
  });
}

export function showRewarded(): Promise<boolean> {
  if (!rewardAdsConfigured) return Promise.reject(Error('ad unit missing'));
  return ios ? showNative() : showWeb();
}
