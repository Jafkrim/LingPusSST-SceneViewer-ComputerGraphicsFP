import { buttonCreate }  from '../../../ui-kit/widget/buttonCreate.js';
import { itemCreate }    from '../../../ui-kit/widget/itemCreate.js';
import { panelCreate }   from '../../../ui-kit/widget/panelCreate.js';
import { shelfCreate }   from '../../../ui-kit/widget/shelfCreate.js';

// The scene list ("world list"): one card per scene of the scanned content, in groups by content source id: the first shelf of the setting `shelves`
// on top (built-in), the next below (the user's own). Each group is one row that scrolls left-right when its cards are wider than the panel;
// the body of the panel scrolls up-down when the groups are taller than the page, and Back stays in view. Choosing a card opens that scene in play.
// A scene is opened by a full page reload with its id (the v1 way, see the World host contract), so the state is clean.
export const appModes = ['menu'];

export function activate(ctx, api) {
  const get = ctx.settings.get;
  let shown = null;   // the panel this screen built last

  // the list follows the content: when a scene file is added, renamed or removed while this list is on screen, it is built again
  const off = ctx.service.require('content').onChange(() => { if (shown?.isConnected) api.refresh(); });
  ctx.scope.add(off);

  return {
    build() {
      const content = ctx.service.require('content');
      const scenes  = content.scenes();
      const card    = (scene) => {
        const pack = content.packs().find((item) => item.id === scene.pack);
        return itemCreate({
          label   : scene.name,
          detail  : pack?.name ?? scene.pack,
          picture : pack?.defaultScene === scene.id ? pack.thumbnail : null,
          onClick : () => ctx.mode.request(get('mode'), { [get('sceneParam')]: scene.id }, { reload: true })
            .catch((error) => ctx.log.error(`opening \"${scene.id}\" failed: ${error.message}`)),
        });
      };

      return (shown = panelCreate({
        title    : get('title'),
        size     : get('panelSize'),
        children : [shelfCreate({
          groups: get('shelves').map(({ title, source, empty }) => ({
            title,
            empty,
            children: scenes.filter((scene) => scene.source === source).map(card),
          })),
        })],
        footer   : [buttonCreate({ label: get('backLabel'), onClick: () => api.home() })],
      }));
    },
  };
}
