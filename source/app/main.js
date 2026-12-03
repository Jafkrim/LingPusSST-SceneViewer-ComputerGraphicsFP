import bootStart from '../core/bootStart.js';
import config    from 'virtual:config-manifest';
import manifest  from 'virtual:module-manifest';
import saved     from 'virtual:saved-sync';

bootStart({ manifest, config, saved });
