import previewSettings from '@/config/previewSettings.json';

/** Attaches pointer drag-and-drop emission (`content:dragStart`/`Move`/`End`) to an asset card. */
export function attachAssetCardDrag(
  cardEl,
  item,
  { eventBus, thresholdPx = previewSettings.contentBrowser.assetDrag.thresholdPx }
) {
  cardEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const startX = e.clientX;
    const startY = e.clientY;
    let draggingAsset = false;

    const payload = {
      ...item,
      category: item.folder,
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };

    const onMove = (moveEvt) => {
      if (!draggingAsset) {
        if (Math.hypot(moveEvt.clientX - startX, moveEvt.clientY - startY) < thresholdPx) {
          return;
        }
        draggingAsset = true;
        eventBus?.emit?.('content:dragStart', {
          item: payload,
          clientX: moveEvt.clientX,
          clientY: moveEvt.clientY,
        });
      }

      eventBus?.emit?.('content:dragMove', {
        item: payload,
        clientX: moveEvt.clientX,
        clientY: moveEvt.clientY,
      });
    };

    const onUp = (upEvt) => {
      cleanup();
      if (draggingAsset) {
        eventBus?.emit?.('content:dragEnd', {
          item: payload,
          clientX: upEvt.clientX,
          clientY: upEvt.clientY,
          cancelled: false,
        });
      }
    };

    const onCancel = () => {
      cleanup();
      if (draggingAsset) {
        eventBus?.emit?.('content:dragEnd', {
          item: payload,
          cancelled: true,
        });
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  });
}
