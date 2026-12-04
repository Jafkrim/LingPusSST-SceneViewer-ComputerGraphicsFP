import bootStart from '../core/bootStart.js';
import config    from 'virtual:config-manifest';
import content   from 'virtual:content-manifest';
import write     from 'virtual:content-write';
import manifest  from 'virtual:module-manifest';
import saved     from 'virtual:saved-sync';
import project   from '../config/projectSettings.js';

const app = await bootStart({ manifest, config, saved, provide: { 'content-manifest': content, 'content-write': write } });

// dev handle for the console: lingpus.mode.current, lingpus.service.get('rendering').stats()
globalThis[project.scope] = app;
