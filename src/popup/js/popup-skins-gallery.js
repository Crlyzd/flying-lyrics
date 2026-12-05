// =========================================================
//  popup-skins-gallery.js
//  Stateless Skin Gallery DOM builders, search/sort helpers,
//  lazy banner observer, and gallery-full limit banner helpers.
// =========================================================

window.FLYING_LYRICS = window.FLYING_LYRICS || {};
window.FLYING_LYRICS.popup = window.FLYING_LYRICS.popup || {};

(() => {
    function matchesSkinQuery(query, ...fields) {
        const needle = (query || '').trim().toLowerCase();
        if (!needle) return true;
        return fields.some(val => (val || '').toLowerCase().includes(needle));
    }

    function sortSavedSkinsAlphabetically(skins) {
        return [...skins].sort((a, b) =>
            (a?.name || 'Saved Skin').localeCompare(
                b?.name || 'Saved Skin',
                undefined,
                { sensitivity: 'base', numeric: true }
            )
        );
    }

    function createGalleryGroup(label, countMeta) {
        const group = document.createElement('div');
        group.className = 'skin-gallery-group';

        const heading = document.createElement('span');
        heading.className = 'skin-gallery-group-label';
        heading.textContent = label;

        if (!countMeta) {
            group.appendChild(heading);
            return group;
        }

        group.dataset.group = 'saved';
        const header = document.createElement('div');
        header.className = 'skin-gallery-group-header';

        const badge = document.createElement('span');
        const isFull = countMeta.used >= countMeta.max;
        badge.className = `skin-gallery-count${isFull ? ' is-full' : ''}`;
        badge.textContent = `${countMeta.used} / ${countMeta.max}`;

        header.append(heading, badge);
        group.appendChild(header);
        return group;
    }

    function createBannerObserver(rootEl) {
        if (typeof IntersectionObserver !== 'function' || !rootEl) return null;
        return new IntersectionObserver((entries, obs) => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                const banner = entry.target.dataset.banner;
                if (banner) {
                    entry.target.style.backgroundImage = `url("${banner}")`;
                    delete entry.target.dataset.banner;
                }
                obs.unobserve(entry.target);
            });
        }, {
            root: rootEl,
            rootMargin: '120px 0px',
            threshold: 0.01
        });
    }

    function appendTileActions(tile, opts) {
        const actions = document.createElement('div');
        actions.className = 'skin-banner-actions';
        if (opts.badge) {
            const badge = document.createElement('span');
            badge.className = 'skin-badge-pill';
            badge.textContent = opts.badge;
            actions.appendChild(badge);
        }
        if (opts.onDelete) {
            const del = document.createElement('span');
            del.className = 'skin-tile-del-btn';
            del.textContent = '✕';
            del.title = 'Delete saved skin';
            del.addEventListener('click', (e) => {
                e.stopPropagation();
                opts.onDelete();
            });
            actions.appendChild(del);
        }
        tile.appendChild(actions);
    }

    function createTile(opts) {
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = `skin-banner-tile${opts.active ? ' active' : ''}`;
        if (opts.bgImage?.startsWith('https://') && typeof IntersectionObserver === 'function') {
            tile.dataset.banner = opts.bgImage;
        } else if (opts.bgImage) {
            tile.style.backgroundImage = `url("${opts.bgImage}")`;
        }
        if (opts.dashed) tile.style.borderStyle = 'dashed';

        const scrim = document.createElement('div');
        scrim.className = 'skin-banner-scrim';

        const meta = document.createElement('div');
        meta.className = 'skin-banner-meta';
        const title = document.createElement('div');
        title.className = 'skin-banner-title';
        title.textContent = opts.name;
        const sub = document.createElement('div');
        sub.className = 'skin-banner-sub';
        sub.textContent = opts.sub;
        meta.append(title, sub);

        tile.append(scrim, meta);
        appendTileActions(tile, opts);
        tile.addEventListener('click', opts.onSelect);
        return tile;
    }

    function appendPresetsGroup(container, presets, opts) {
        const matched = (presets || []).filter(p => matchesSkinQuery(opts.searchQuery, p.name, p.sub));
        if (matched.length === 0) return 0;

        const group = createGalleryGroup('Presets');
        matched.forEach(preset => {
            group.appendChild(createTile({
                name: preset.name,
                sub: preset.sub,
                bgImage: preset.asset,
                active: opts.activePreset === preset.id,
                onSelect: () => opts.onSelectPreset(preset)
            }));
        });
        container.appendChild(group);
        return matched.length;
    }

    function appendSavedGroup(container, savedSkins, opts) {
        const matched = sortSavedSkinsAlphabetically(savedSkins)
            .filter(slot => matchesSkinQuery(opts.searchQuery, slot.name, slot.author));
        if (matched.length === 0) return 0;

        const group = createGalleryGroup('Installed & Custom', {
            used: savedSkins.length,
            max: opts.maxSavedSkins
        });
        matched.forEach(slot => {
            const tile = createTile({
                name: slot.name || 'Saved Skin',
                sub: slot.author ? `by ${slot.author}` : (slot.sourceUrl ? 'Community Skin' : 'Custom Skin'),
                bgImage: slot.preview || '',
                active: opts.activePreset === 'custom' && opts.customCss === slot.css,
                onSelect: () => opts.onSelectSaved(slot),
                onDelete: () => opts.onDeleteSaved(slot)
            });
            group.appendChild(tile);
            if (opts.observer && tile.dataset.banner) {
                opts.observer.observe(tile);
            }
        });
        container.appendChild(group);
        return matched.length;
    }

    function renderInstalledGallery(ctx) {
        const container = ctx.el.skinGalleryInstalled;
        if (!container) return;
        container.replaceChildren();

        const presetsCount = appendPresetsGroup(container, ctx.presets, ctx);
        const savedCount = appendSavedGroup(container, ctx.savedSkins, ctx);

        if (ctx.searchQuery.trim() && presetsCount === 0 && savedCount === 0) {
            const empty = document.createElement('div');
            empty.className = 'skin-banner-sub';
            empty.style.padding = '8px 4px';
            empty.textContent = `No installed skins matching "${ctx.searchQuery.trim()}"`;
            container.appendChild(empty);
            return;
        }

        if (!ctx.searchQuery.trim()) {
            container.appendChild(createTile({
                name: '+ Custom CSS Skin',
                sub: 'Paste .css & upload banner',
                badge: '.css',
                bgImage: ctx.activeBannerData,
                dashed: true,
                active: ctx.activePreset === 'custom' && !ctx.savedSkins.some(s => s.css === ctx.customCss),
                onSelect: ctx.onSelectCustom
            }));
        }
    }

    function showLimitBanner(el, message, showManage) {
        if (!el.skinLimitBanner || !el.skinLimitBannerText) return;
        el.skinLimitBannerText.textContent = message;
        el.skinLimitManageBtn?.classList.toggle('hidden', !showManage);
        el.skinLimitBanner.classList.add('visible');
    }

    function hideLimitBanner(el) {
        if (!el.skinLimitBanner) return;
        el.skinLimitBanner.classList.remove('visible');
        if (el.skinLimitBannerText) el.skinLimitBannerText.textContent = '';
    }

    function syncLimitBannerManageBtn(el, isCommunityTab) {
        if (!el.skinLimitBanner?.classList.contains('visible')) return;
        el.skinLimitManageBtn?.classList.toggle('hidden', !isCommunityTab);
    }

    function scrollToSavedGroup(el) {
        const container = el.skinGalleryInstalled;
        const savedGroup = container?.querySelector('[data-group="saved"]');
        if (!container || !savedGroup) return;
        container.scrollTo({ top: Math.max(0, savedGroup.offsetTop), behavior: 'smooth' });
    }

    window.FLYING_LYRICS.popup.skinGallery = {
        createBannerObserver,
        renderInstalledGallery,
        showLimitBanner,
        hideLimitBanner,
        syncLimitBannerManageBtn,
        scrollToSavedGroup
    };
})();
