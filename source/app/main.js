import bootStart from '../core/bootStart.js';
import manifest  from 'virtual:module-manifest';
import saved     from 'virtual:saved-sync';

bootStart({ manifest, saved });
