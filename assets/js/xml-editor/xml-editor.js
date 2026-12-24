/**
 * JATSWizard Visual WYSIWYG JATS XML Editor
 * Modular controller: XML DOM model, anchored XPath engine, patch consolidation,
 * 10-color recursive renderer, visual tables, atomic MathML, WYSIWYG overlay bar,
 * popover attribute editor, schema-guided insertion modal, and change history.
 */
(function (global) {
    'use strict';

    const NS = {
        xml: 'http://www.w3.org/XML/1998/namespace',
        xlink: 'http://www.w3.org/1999/xlink',
        mml: 'http://www.w3.org/1998/Math/MathML',
        ali: 'http://www.niso.org/schemas/ali/1.0/',
        xsi: 'http://www.w3.org/2001/XMLSchema-instance',
    };

    const Schema = global.JatsXmlSchema;

    class JatsXmlEditor {
        constructor(config) {
            this.engineBaseUrl = config.engineBaseUrl || '';
            this.directMode = !!config.directMode;
            this.dataUrl = config.dataUrl || (this.engineBaseUrl ? (this.engineBaseUrl + '&op=xml_editor_data') : '');
            this.saveUrl = config.saveUrl || (this.engineBaseUrl ? (this.engineBaseUrl + '&op=save_xml_patches') : '');
            this.csrfToken = config.csrfToken || '';
            this.returnUrl = config.returnUrl || '';
            this.scieloEnabled = !!config.scieloEnabled;
            this.i18n = config.i18n || {};
            this.imageBaseUrl = config.imageBaseUrl || (this.engineBaseUrl ? (this.engineBaseUrl + '&op=img&img=') : '');

            this.xmlDoc = null;
            this._originalXmlProlog = '';
            this.patches = [];
            this.activeTab = 'body';
            this.dirty = false;

            // Runtime maps tying live DOM elements to UIDs & patch records
            this._uidSeq = 1;
            this._nodeToUid = new WeakMap();
            this._uidToNode = new Map();
            this._insertedPatchByNode = new WeakMap();
            this._collapsedUids = new Set();

            // Active interactive state
            this._activeEdit = null; // { xmlEl, boxEl, editableEl, toolbarEl, isInlineBox, inlineMap }
            this._popoverTargetEl = null;
            this._popoverDraftAttrs = {};
            this._insertContext = null; // { parentEl, position }

            this._cacheDom();
            this._bindGlobalEvents();
        }

        t(key, fallback) {
            return (this.i18n && this.i18n[key]) ? this.i18n[key] : (fallback || key);
        }

        _cacheDom() {
            this.elCanvas = document.getElementById('xe-canvas');
            this.elMain = document.getElementById('xe-main');
            this.elHistoryCount = document.getElementById('xe-history-count');
            this.elDirtyBadge = document.getElementById('xe-dirty-badge');
            this.elStandardBadge = document.getElementById('xe-standard-badge');
            this.elFeedback = document.getElementById('xe-feedback');
            this.elFeedbackText = document.getElementById('xe-feedback-text');
            this.elLoading = document.getElementById('xe-loading-overlay');
            this.elLoadingText = document.getElementById('xe-loading-text');

            this.elPopover = document.getElementById('xe-node-popover');
            this.elPopFullTag = document.getElementById('xe-pop-fulltag');
            this.elPopAttrsList = document.getElementById('xe-pop-attrs-list');
            this.elPopNewAttrName = document.getElementById('xe-pop-new-attr-name');
            this.elPopNewAttrValWrap = document.getElementById('xe-pop-new-attr-val-wrap');
            this.elPopAddAttrBox = document.getElementById('xe-pop-add-attr-box');

            this.elInsertDialog = document.getElementById('xe-insert-dialog');
            this.elInsertTagSelect = document.getElementById('xe-insert-tag-select');
            this.elInsertParentInfo = document.getElementById('xe-insert-parent-info');
            this.elInsertAttrsSection = document.getElementById('xe-insert-attrs-section');
            this.elInsertAttrsList = document.getElementById('xe-insert-attrs-list');
            this.elInsertCreateBtn = document.getElementById('xe-insert-create-btn');
        }

        _bindGlobalEvents() {
            // Tabs
            document.querySelectorAll('.xe-tab-btn').forEach((btn) => {
                btn.addEventListener('click', () => {
                    this._commitActiveEdit();
                    this.switchTab(btn.dataset.tab);
                });
            });

            // Topbar actions
            document.getElementById('xe-btn-save').addEventListener('click', () => this.save());
            const btnReset = document.getElementById('xe-btn-reset');
            if (btnReset) {
                btnReset.addEventListener('click', () => this.reset());
            }
            document.getElementById('xe-btn-close').addEventListener('click', () => this.requestClose());
            document.getElementById('xe-feedback-close').addEventListener('click', () => this.hideFeedback());

            // Expand / Collapse all controls in tabs bar
            const btnCollapseAll = document.getElementById('xe-btn-collapse-all');
            const btnExpandAll = document.getElementById('xe-btn-expand-all');
            if (btnCollapseAll) {
                btnCollapseAll.addEventListener('click', () => this.setAllCollapsedInActiveTab(true));
            }
            if (btnExpandAll) {
                btnExpandAll.addEventListener('click', () => this.setAllCollapsedInActiveTab(false));
            }

            // Popover controls
            this.elPopNewAttrName.addEventListener('change', () => this._renderNewAttrValueControl());
            document.getElementById('xe-pop-add-attr-btn').addEventListener('click', () => this._addDraftAttribute());
            document.getElementById('xe-pop-apply-btn').addEventListener('click', () => this._applyPopoverAttributes());
            document.getElementById('xe-pop-delete-btn').addEventListener('click', () => this._deletePopoverTarget());
            const popCloseBtn = document.getElementById('xe-pop-close-btn');
            if (popCloseBtn) {
                popCloseBtn.addEventListener('click', () => this._hidePopover());
            }

            // Close fallback popover on outside click
            document.addEventListener('mousedown', (e) => {
                if (this._isPopoverOpen() && !this.elPopover.contains(e.target) && !e.target.closest('.xe-menu-trigger')) {
                    this._hidePopover();
                }
            });

            // Insert modal controls
            this.elInsertTagSelect.addEventListener('change', () => this._renderInsertModalAttrs());
            document.getElementById('xe-insert-create-btn').addEventListener('click', () => this._confirmInsertElement());
            document.getElementById('xe-insert-cancel-btn').addEventListener('click', () => this.elInsertDialog.close());
            document.getElementById('xe-insert-close-x').addEventListener('click', () => this.elInsertDialog.close());

            // Global Escape handler for active WYSIWYG edit
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && this._activeEdit) {
                    e.preventDefault();
                    e.stopPropagation();
                    this._commitActiveEdit();
                }
            });

            // Listen to parent modal requests
            window.addEventListener('message', (e) => {
                if (e.origin !== window.location.origin) return;
                if (e.data && e.data.type === 'jatsXmlEditorRequestClose') {
                    this.requestClose();
                } else if (e.data && e.data.type === 'jatsXmlEditorSwitchTab' && e.data.tab) {
                    this.switchTab(e.data.tab);
                }
            });

            window.addEventListener('beforeunload', (e) => {
                if (this.dirty) {
                    e.preventDefault();
                    e.returnValue = '';
                }
            });
        }

        async init() {
            this.showLoading(this.t('loading', 'Cargando documento XML...'));
            try {
                const resp = await fetch(this.dataUrl, { credentials: 'same-origin' });
                if (!resp.ok) {
                    throw new Error('HTTP ' + resp.status);
                }
                const payload = await resp.json();
                this._loadPayload(payload);

                // Check URL query param for initial tab (e.g. tab=history)
                const params = new URLSearchParams(window.location.search);
                const reqTab = params.get('tab');
                const validTabs = this.directMode ? ['front', 'body', 'back'] : ['front', 'body', 'back', 'history'];
                if (reqTab && validTabs.includes(reqTab)) {
                    this.activeTab = reqTab;
                }
                this.switchTab(this.activeTab);
            } catch (err) {
                console.error('XML Editor init error:', err);
                this.showFeedback('danger', (this.t('saveError', 'Error')) + ': ' + err.message);
            } finally {
                this.hideLoading();
            }
        }

        _loadPayload(payload) {
            if (typeof payload.directMode === 'boolean') {
                this.directMode = payload.directMode;
            }
            this.scieloEnabled = !!payload.scieloEnabled;
            if (payload.imageBaseUrl) {
                this.imageBaseUrl = payload.imageBaseUrl;
            }
            this.patches = (!this.directMode && Array.isArray(payload.xmlPatches))
                ? payload.xmlPatches.map((p) => Object.assign({}, p))
                : [];

            this._uidSeq = 1;
            this._nodeToUid = new WeakMap();
            this._uidToNode = new Map();
            this._insertedPatchByNode = new WeakMap();
            this._collapsedUids = new Set();

            const rawXml = payload.xml || '<article><front/><body/><back/></article>';
            const declMatch = rawXml.match(/^\s*(<\?xml[\s\S]*?\?>)/i);
            this._originalXmlProlog = declMatch ? declMatch[1] : '<?xml version="1.0" encoding="UTF-8"?>';

            const parser = new DOMParser();
            const doc = parser.parseFromString(rawXml, 'application/xml');
            const parseErr = doc.querySelector('parsererror');
            if (parseErr) {
                throw new Error('XML parse error: ' + parseErr.textContent);
            }
            this.xmlDoc = doc;

            // Update standard badge
            if (this.elStandardBadge) {
                this.elStandardBadge.classList.toggle('is-scielo', this.scieloEnabled);
                this.elStandardBadge.textContent = this.scieloEnabled
                    ? this.t('standardScielo', 'JATS 1.1 · SciELO SPS 1.9')
                    : this.t('standardJats11', 'JATS 1.1');
            }

            this.setDirty(false);
            this._updateHistoryBadge();
        }

        setDirty(flag) {
            this.dirty = !!flag;
            if (this.elDirtyBadge) {
                this.elDirtyBadge.classList.toggle('is-visible', this.dirty);
            }
            if (window.parent && window.parent !== window) {
                window.parent.postMessage({ type: 'jatsXmlEditorDirtyState', dirty: this.dirty }, window.location.origin);
            }
        }

        showLoading(msg) {
            this.elLoadingText.textContent = msg || this.t('loading', 'Cargando...');
            this.elLoading.classList.add('is-visible');
        }

        hideLoading() {
            this.elLoading.classList.remove('is-visible');
        }

        showFeedback(type, message) {
            this.elFeedback.className = 'xe-feedback is-visible is-' + type;
            this.elFeedbackText.textContent = message;
        }

        hideFeedback() {
            this.elFeedback.classList.remove('is-visible');
        }

        switchTab(tab) {
            this._hidePopover();
            this.activeTab = tab;
            document.querySelectorAll('.xe-tab-btn').forEach((btn) => {
                const isActive = btn.dataset.tab === tab;
                btn.classList.toggle('is-active', isActive);
                btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
            });
            const treeTools = document.getElementById('xe-tabs-tree-tools');
            if (treeTools) {
                treeTools.style.display = tab === 'history' ? 'none' : '';
            }
            this.render();
            this.elMain.scrollTop = 0;
        }

        setAllCollapsedInActiveTab(collapsed) {
            this._commitActiveEdit();
            if (!this.xmlDoc || !this.xmlDoc.documentElement || this.activeTab === 'history') return;
            const sectionEl = Array.from(this.xmlDoc.documentElement.children).find(
                (el) => el.nodeName.toLowerCase() === this.activeTab
            );
            if (!sectionEl) return;

            const walk = (el, isRoot) => {
                const uid = this._getNodeUid(el);
                if (!isRoot) {
                    if (collapsed) {
                        this._collapsedUids.add(uid);
                    } else {
                        this._collapsedUids.delete(uid);
                    }
                } else if (!collapsed) {
                    this._collapsedUids.delete(uid);
                }
                Array.from(el.children || []).forEach((ch) => walk(ch, false));
            };
            walk(sectionEl, true);

            const scrollTop = this.elMain.scrollTop;
            this.render();
            this.elMain.scrollTop = scrollTop;
        }

        _buildCollapsedSummary(xmlEl) {
            const tagLower = xmlEl.nodeName.toLowerCase();
            if (tagLower === 'graphic' || tagLower === 'inline-graphic') {
                return xmlEl.getAttributeNS(NS.xlink, 'href') || xmlEl.getAttribute('xlink:href') || '';
            }
            if (Schema.isAtomicTag(tagLower)) {
                return this.t('mathAtomicLabel', 'Fórmula MathML');
            }

            const childEls = Array.from(xmlEl.children || []);
            const titleEl = childEls.find((c) => c.nodeName.toLowerCase() === 'title');
            const labelEl = childEls.find((c) => c.nodeName.toLowerCase() === 'label');
            const parts = [];
            if (labelEl && labelEl.textContent.trim()) {
                parts.push(labelEl.textContent.trim());
            }
            if (titleEl && titleEl.textContent.trim()) {
                parts.push(titleEl.textContent.trim());
            }

            let text = parts.join(' · ');
            if (!text) {
                text = (xmlEl.textContent || '').replace(/\s+/g, ' ').trim();
            }
            if (text.length > 90) {
                text = text.slice(0, 87) + '…';
            }

            if (childEls.length > 0 && !Schema.canEditInlineText(xmlEl)) {
                const countTpl = this.t('collapsedElementsCount', '{count} elementos');
                const countStr = countTpl.replace('{count}', String(childEls.length));
                return text ? `${text} (${countStr})` : countStr;
            }
            return text || this.t('emptyPlaceholder', '(vacío)');
        }

        _attachCollapseControls(box, xmlEl, uid) {
            const isCollapsed = this._collapsedUids.has(uid);
            box.classList.toggle('is-collapsed', isCollapsed);

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'xe-collapse-btn';
            const updateBtn = (collapsedNow) => {
                btn.setAttribute('aria-expanded', collapsedNow ? 'false' : 'true');
                btn.title = collapsedNow
                    ? this.t('expandElement', 'Desplegar elemento')
                    : this.t('collapseElement', 'Colapsar elemento');
                btn.setAttribute('aria-label', btn.title);
                btn.innerHTML = collapsedNow
                    ? '<i class="fa-solid fa-caret-right" aria-hidden="true"></i>'
                    : '<i class="fa-solid fa-caret-down" aria-hidden="true"></i>';
            };
            updateBtn(isCollapsed);

            const summary = document.createElement('div');
            summary.className = 'xe-collapsed-summary';
            summary.textContent = isCollapsed ? this._buildCollapsedSummary(xmlEl) : '';

            const toggle = (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (this._activeEdit && box.contains(this._activeEdit.hostBoxEl)) {
                    this._commitActiveEdit();
                }
                const nextCollapsed = !this._collapsedUids.has(uid);
                if (nextCollapsed) {
                    this._collapsedUids.add(uid);
                } else {
                    this._collapsedUids.delete(uid);
                }
                box.classList.toggle('is-collapsed', nextCollapsed);
                updateBtn(nextCollapsed);
                if (nextCollapsed) {
                    summary.textContent = this._buildCollapsedSummary(xmlEl);
                }
            };

            btn.addEventListener('click', toggle);
            summary.addEventListener('click', (e) => {
                if (!this._collapsedUids.has(uid)) return;
                toggle(e);
            });

            box.insertBefore(summary, box.firstChild);
            box.insertBefore(btn, box.firstChild);
        }

        _getNodeUid(xmlEl) {
            let uid = this._nodeToUid.get(xmlEl);
            if (!uid) {
                uid = 'xe_' + (this._uidSeq++);
                this._nodeToUid.set(xmlEl, uid);
            }
            this._uidToNode.set(uid, xmlEl);
            return uid;
        }

        _updateHistoryBadge() {
            if (!this.elHistoryCount) return;
            const total = this.patches.length;
            const invalid = this.patches.filter((p) => p.status === 'invalid').length;
            this.elHistoryCount.textContent = invalid > 0 ? `${total} (${invalid} ⚠)` : String(total);
            this.elHistoryCount.classList.toggle('has-invalid', invalid > 0);
        }

        // ==================== XPath & XML Serialization Helpers ====================

        _getAttributesMap(xmlEl) {
            const map = {};
            if (!xmlEl || !xmlEl.attributes) return map;
            for (let i = 0; i < xmlEl.attributes.length; i++) {
                const attr = xmlEl.attributes[i];
                if (attr.name === 'xmlns' || attr.name.startsWith('xmlns:')) continue;
                map[attr.name] = attr.value;
            }
            return map;
        }

        _canonicalAttrs(map) {
            const out = {};
            Object.keys(map || {}).sort().forEach((k) => {
                if (k === 'xmlns' || k.startsWith('xmlns:')) return;
                if (map[k] !== null && map[k] !== undefined) {
                    out[k] = String(map[k]);
                }
            });
            return out;
        }

        _attrsEqual(a, b) {
            const ca = this._canonicalAttrs(a);
            const cb = this._canonicalAttrs(b);
            const ka = Object.keys(ca);
            const kb = Object.keys(cb);
            if (ka.length !== kb.length) return false;
            return ka.every((k) => ca[k] === cb[k]);
        }

        _escapeXmlText(str) {
            return String(str)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');
        }

        _escapeXmlAttr(str) {
            return this._escapeXmlText(str)
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&apos;');
        }

        _serializeXmlNode(node) {
            if (!node) return '';
            if (node.nodeType === 3 || node.nodeType === 4) {
                return this._escapeXmlText(node.nodeValue || '');
            }
            if (node.nodeType !== 1) return '';
            const attrs = this._getAttributesMap(node);
            let attrStr = '';
            Object.keys(attrs).sort().forEach((k) => {
                attrStr += ` ${k}="${this._escapeXmlAttr(attrs[k])}"`;
            });
            const inner = this._serializeInnerXml(node);
            if (inner === '' && Schema.isEmptyTag(node.nodeName)) {
                return `<${node.nodeName}${attrStr}/>`;
            }
            return `<${node.nodeName}${attrStr}>${inner}</${node.nodeName}>`;
        }

        _serializeInnerXml(xmlEl) {
            if (!xmlEl) return '';
            let out = '';
            for (let i = 0; i < xmlEl.childNodes.length; i++) {
                out += this._serializeXmlNode(xmlEl.childNodes[i]);
            }
            return out;
        }

        _canonicalizeInnerXml(xmlStr) {
            const trimmed = String(xmlStr || '').trim();
            if (trimmed === '') return '';
            const wrapped = `<__root__ xmlns:xlink="${NS.xlink}" xmlns:mml="${NS.mml}" xmlns:ali="${NS.ali}" xmlns:xsi="${NS.xsi}">${trimmed}</__root__>`;
            const parser = new DOMParser();
            const doc = parser.parseFromString(wrapped, 'application/xml');
            if (doc.querySelector('parsererror') || !doc.documentElement) {
                return trimmed.replace(/\s+/g, ' ');
            }
            const walk = (parent) => {
                let res = '';
                for (let i = 0; i < parent.childNodes.length; i++) {
                    const ch = parent.childNodes[i];
                    if (ch.nodeType === 3 || ch.nodeType === 4) {
                        const txt = (ch.nodeValue || '').replace(/\s+/g, ' ');
                        if (txt === ' ') {
                            const prev = ch.previousSibling;
                            const next = ch.nextSibling;
                            const prevElem = (!prev || prev.nodeType === 1);
                            const nextElem = (!next || next.nodeType === 1);
                            if (prevElem && nextElem) {
                                const isInlineAdj = (prev && prev.nodeType === 1 && (Schema.isInlineWysiwygTag(prev.nodeName) || Schema.isInlineElementTag(prev.nodeName))) ||
                                    (next && next.nodeType === 1 && (Schema.isInlineWysiwygTag(next.nodeName) || Schema.isInlineElementTag(next.nodeName)));
                                if (!isInlineAdj) continue;
                            }
                        }
                        res += this._escapeXmlText(txt);
                    } else if (ch.nodeType === 1) {
                        const attrs = this._canonicalAttrs(this._getAttributesMap(ch));
                        let aStr = '';
                        Object.keys(attrs).forEach((k) => {
                            aStr += ` ${k}="${this._escapeXmlAttr(attrs[k])}"`;
                        });
                        const inner = walk(ch);
                        res += inner === '' ? `<${ch.nodeName}${aStr}/>` : `<${ch.nodeName}${aStr}>${inner}</${ch.nodeName}>`;
                    }
                }
                return res;
            };
            return walk(doc.documentElement).trim();
        }

        _parseFragmentIntoDoc(fragmentXml) {
            if (!fragmentXml) return [];
            const wrapped = `<__root__ xmlns:xlink="${NS.xlink}" xmlns:mml="${NS.mml}" xmlns:ali="${NS.ali}" xmlns:xsi="${NS.xsi}">${fragmentXml}</__root__>`;
            const parser = new DOMParser();
            const tmp = parser.parseFromString(wrapped, 'application/xml');
            if (tmp.querySelector('parsererror') || !tmp.documentElement) {
                return null;
            }
            const nodes = [];
            for (let i = 0; i < tmp.documentElement.childNodes.length; i++) {
                nodes.push(this.xmlDoc.importNode(tmp.documentElement.childNodes[i], true));
            }
            return nodes;
        }

        _nsResolver(prefix) {
            return NS[prefix] || null;
        }

        _evaluateXPath(xpathExpr) {
            if (!this.xmlDoc || !xpathExpr) return [];
            try {
                const res = this.xmlDoc.evaluate(
                    xpathExpr,
                    this.xmlDoc,
                    (p) => this._nsResolver(p),
                    XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
                    null
                );
                const out = [];
                for (let i = 0; i < res.snapshotLength; i++) {
                    out.push(res.snapshotItem(i));
                }
                return out;
            } catch (e) {
                return [];
            }
        }

        _isUniqueId(idVal) {
            if (!idVal || idVal.includes("'") || idVal.includes('"')) return false;
            const matches = this._evaluateXPath(`//*[@id='${idVal}']`);
            return matches.length === 1;
        }

        _getSectionForNode(xmlEl) {
            let cur = xmlEl;
            while (cur && cur.nodeType === 1) {
                const name = cur.nodeName.toLowerCase();
                if (name === 'front' || name === 'body' || name === 'back') return name;
                cur = cur.parentNode;
            }
            return 'body';
        }

        /**
         * Builds a resilient XPath anchored to the closest ancestor with a unique @id
         * (e.g. /article/body/sec[@id='sec-2']/p[3]) or full positional path.
         */
        computeXPath(xmlEl) {
            if (!xmlEl || xmlEl.nodeType !== 1) return '';
            const segments = [];
            let cur = xmlEl;
            while (cur && cur.nodeType === 1) {
                const tag = cur.nodeName;
                if (tag === 'article' && cur === this.xmlDoc.documentElement) {
                    segments.unshift('/article');
                    break;
                }
                if (tag === 'front' || tag === 'body' || tag === 'back') {
                    segments.unshift('/article/' + tag);
                    break;
                }
                const idVal = cur.getAttribute('id');
                if (idVal && this._isUniqueId(idVal)) {
                    const section = this._getSectionForNode(cur);
                    const candidate = `/article/${section}//${tag}[@id='${idVal}']` + (segments.length ? '/' + segments.join('/') : '');
                    const hits = this._evaluateXPath(candidate);
                    if (hits.length === 1 && hits[0] === xmlEl) {
                        return candidate;
                    }
                }
                // Positional index among same-tag siblings
                let idx = 1;
                let sib = cur.previousElementSibling;
                while (sib) {
                    if (sib.nodeName === tag) idx++;
                    sib = sib.previousElementSibling;
                }
                segments.unshift(`${tag}[${idx}]`);
                cur = cur.parentNode;
            }
            return segments.join('/').replace(/^\/article\//, '/article/');
        }

        _formatTagLabel(xmlEl, selfClosing) {
            const attrs = this._getAttributesMap(xmlEl);
            const parts = [xmlEl.nodeName];
            Object.keys(attrs).forEach((k) => {
                parts.push(`${k}="${attrs[k]}"`);
            });
            return `<${parts.join(' ')}${selfClosing ? '/' : ''}>`;
        }

        // ==================== Patch Recording & Consolidation (Decision #6) ====================

        _newPatchId() {
            return 'patch_' + Date.now() + '_' + Math.floor(Math.random() * 100000);
        }

        _findPersistedInsertPatchForNode(xmlEl) {
            if (this._insertedPatchByNode.has(xmlEl)) {
                return this._insertedPatchByNode.get(xmlEl);
            }
            if (!xmlEl || !xmlEl.parentNode || xmlEl.parentNode.nodeType !== 1) return null;
            const parentXpath = this.computeXPath(xmlEl.parentNode);
            const siblings = Array.from(xmlEl.parentNode.children);
            const pos = siblings.indexOf(xmlEl);
            if (pos < 0) return null;
            const match = this.patches.find((p) =>
                p.op === 'insert_element' &&
                p.status !== 'invalid' &&
                p.parentXpath === parentXpath &&
                p.tag === xmlEl.nodeName &&
                Number(p.position) === pos
            );
            if (match) {
                this._insertedPatchByNode.set(xmlEl, match);
            }
            return match || null;
        }

        recordEditContent(xmlEl, oldInnerXml, newInnerXml) {
            if (this._canonicalizeInnerXml(oldInnerXml) === this._canonicalizeInnerXml(newInnerXml)) {
                return false;
            }
            if (this.directMode) {
                this.setDirty(true);
                return true;
            }

            // If this node was inserted via insert_element, consolidate directly into it
            const insPatch = this._findPersistedInsertPatchForNode(xmlEl);
            if (insPatch) {
                insPatch.contentXml = newInnerXml;
                insPatch.timestamp = new Date().toISOString();
                insPatch.status = 'pending';
                insPatch.invalidReason = null;
                this.setDirty(true);
                this._updateHistoryBadge();
                return true;
            }

            const xpath = this.computeXPath(xmlEl);
            const tag = xmlEl.nodeName;
            const existing = this.patches.find((p) =>
                p.op === 'edit_content' &&
                p.status !== 'invalid' &&
                p.xpath === xpath &&
                p.tag === tag
            );

            if (existing) {
                if (this._canonicalizeInnerXml(existing.originalXml) === this._canonicalizeInnerXml(newInnerXml)) {
                    // Reverted back to original — remove no-op patch
                    this.patches = this.patches.filter((p) => p !== existing);
                } else {
                    existing.newXml = newInnerXml;
                    existing.timestamp = new Date().toISOString();
                    existing.status = 'pending';
                    existing.invalidReason = null;
                }
            } else {
                this.patches.push({
                    id: this._newPatchId(),
                    timestamp: new Date().toISOString(),
                    op: 'edit_content',
                    section: this._getSectionForNode(xmlEl),
                    xpath,
                    tag,
                    originalXml: oldInnerXml,
                    newXml: newInnerXml,
                    status: 'pending',
                    invalidReason: null,
                });
            }

            this.setDirty(true);
            this._updateHistoryBadge();
            return true;
        }

        recordEditAttrs(xmlEl, oldAttrs, newAttrs, innerXmlBefore) {
            if (this._attrsEqual(oldAttrs, newAttrs)) {
                return false;
            }
            if (this.directMode) {
                this.setDirty(true);
                return true;
            }

            const insPatch = this._findPersistedInsertPatchForNode(xmlEl);
            if (insPatch) {
                insPatch.attrs = this._canonicalAttrs(newAttrs);
                insPatch.timestamp = new Date().toISOString();
                insPatch.status = 'pending';
                insPatch.invalidReason = null;
                this.setDirty(true);
                this._updateHistoryBadge();
                return true;
            }

            // Compute XPath BEFORE changing @id if @id was modified
            const xpath = this.computeXPath(xmlEl);
            const tag = xmlEl.nodeName;
            const existing = this.patches.find((p) =>
                p.op === 'edit_attrs' &&
                p.status !== 'invalid' &&
                p.xpath === xpath &&
                p.tag === tag
            );

            if (existing) {
                if (this._attrsEqual(existing.originalAttrs, newAttrs)) {
                    this.patches = this.patches.filter((p) => p !== existing);
                } else {
                    existing.newAttrs = this._canonicalAttrs(newAttrs);
                    existing.timestamp = new Date().toISOString();
                    existing.status = 'pending';
                    existing.invalidReason = null;
                }
            } else {
                this.patches.push({
                    id: this._newPatchId(),
                    timestamp: new Date().toISOString(),
                    op: 'edit_attrs',
                    section: this._getSectionForNode(xmlEl),
                    xpath,
                    tag,
                    originalAttrs: this._canonicalAttrs(oldAttrs),
                    newAttrs: this._canonicalAttrs(newAttrs),
                    originalXml: innerXmlBefore,
                    status: 'pending',
                    invalidReason: null,
                });
            }

            this.setDirty(true);
            this._updateHistoryBadge();
            return true;
        }

        recordInsertElement(parentEl, position, newEl, attrsMap) {
            if (this.directMode) {
                this.setDirty(true);
                return null;
            }
            const parentXpath = this.computeXPath(parentEl);
            const patch = {
                id: this._newPatchId(),
                timestamp: new Date().toISOString(),
                op: 'insert_element',
                section: this._getSectionForNode(parentEl),
                parentXpath,
                position,
                tag: newEl.nodeName,
                attrs: this._canonicalAttrs(attrsMap),
                contentXml: '',
                status: 'pending',
                invalidReason: null,
            };
            this.patches.push(patch);
            this._insertedPatchByNode.set(newEl, patch);
            this.setDirty(true);
            this._updateHistoryBadge();
            return patch;
        }

        recordDeleteElement(xmlEl) {
            if (this.directMode) {
                this.setDirty(true);
                return;
            }
            // If newly inserted in this session/catalog, just drop the insert patch
            const insPatch = this._findPersistedInsertPatchForNode(xmlEl);
            if (insPatch) {
                this.patches = this.patches.filter((p) => p !== insPatch);
                this._insertedPatchByNode.delete(xmlEl);
                this.setDirty(true);
                this._updateHistoryBadge();
                return;
            }

            const xpath = this.computeXPath(xmlEl);
            const tag = xmlEl.nodeName;

            // Consolidate any prior edit_content / edit_attrs on this exact node
            let baselineXml = this._serializeInnerXml(xmlEl);
            let baselineAttrs = this._canonicalAttrs(this._getAttributesMap(xmlEl));
            const priorContent = this.patches.find((p) => p.op === 'edit_content' && p.xpath === xpath && p.tag === tag);
            if (priorContent && priorContent.originalXml !== undefined) {
                baselineXml = priorContent.originalXml;
            }
            const priorAttrs = this.patches.find((p) => p.op === 'edit_attrs' && p.xpath === xpath && p.tag === tag);
            if (priorAttrs && priorAttrs.originalAttrs) {
                baselineAttrs = priorAttrs.originalAttrs;
            }

            this.patches = this.patches.filter((p) =>
                !((p.op === 'edit_content' || p.op === 'edit_attrs') && p.xpath === xpath && p.tag === tag)
            );

            this.patches.push({
                id: this._newPatchId(),
                timestamp: new Date().toISOString(),
                op: 'delete_element',
                section: this._getSectionForNode(xmlEl),
                xpath,
                tag,
                originalAttrs: baselineAttrs,
                originalXml: baselineXml,
                status: 'pending',
                invalidReason: null,
            });

            this.setDirty(true);
            this._updateHistoryBadge();
        }

        // ==================== Tree Rendering ====================

        render() {
            this.elCanvas.innerHTML = '';
            this.elCanvas.classList.toggle('xe-body-preview', this.activeTab === 'body');

            if (this.activeTab === 'history') {
                this._renderHistoryTab();
                return;
            }

            if (!this.xmlDoc || !this.xmlDoc.documentElement) {
                return;
            }

            const sectionEl = Array.from(this.xmlDoc.documentElement.children).find(
                (el) => el.nodeName.toLowerCase() === this.activeTab
            );

            if (!sectionEl) {
                const empty = document.createElement('div');
                empty.className = 'xe-empty-state';
                empty.textContent = this.t('noSectionContent', 'Esta sección no existe en el documento XML.');
                this.elCanvas.appendChild(empty);
                return;
            }

            const rendered = this._renderElementNode(sectionEl, 0);
            this.elCanvas.appendChild(rendered);
        }

        _renderElementNode(xmlEl, depth) {
            const tag = xmlEl.nodeName;
            const tagLower = tag.toLowerCase();
            const uid = this._getNodeUid(xmlEl);
            const depthClass = 'xe-depth-' + (depth % 10);

            // 1. Graphic element: dashed container + tag pill + read-only image
            if (tagLower === 'graphic' || tagLower === 'inline-graphic') {
                return this._renderGraphicNode(xmlEl, depth, uid);
            }

            // 2. Empty / self-closing element (never truncated pill + ⋮)
            const hasChildren = xmlEl.childNodes.length > 0 && Array.from(xmlEl.childNodes).some(
                (n) => n.nodeType === 1 || (n.nodeType === 3 && n.nodeValue.trim() !== '')
            );
            if (!hasChildren && Schema.isEmptyTag(tagLower)) {
                return this._renderEmptyPillNode(xmlEl, depth, uid);
            }

            // 3. Atomic MathML block (Decision #5)
            if (Schema.isAtomicTag(tagLower)) {
                return this._renderAtomicMathNode(xmlEl, depth, uid);
            }

            // 4. Visual Table (Decision #5)
            if (tagLower === 'table') {
                return this._renderVisualTableNode(xmlEl, depth, uid);
            }

            // 5. Standard dashed-border XML container
            const box = document.createElement('div');
            box.className = `xe-node ${depthClass} xe-tag-${tagLower}`;
            box.dataset.xeUid = uid;
            box.dataset.xeTag = tag;

            // Top-right tag tab
            box.appendChild(this._createTagTab(xmlEl, false));
            this._attachCollapseControls(box, xmlEl, uid);

            // Decide if inline editable text/WYSIWYG or structural children container
            if (Schema.canEditInlineText(xmlEl)) {
                const editable = this._createMixedEditableArea(xmlEl, depth, box);
                box.appendChild(editable);
            } else {
                const childrenWrap = document.createElement('div');
                childrenWrap.className = 'xe-children';
                const childEls = Array.from(xmlEl.children);
                const allowedChildren = Schema.getAllowedChildren(tagLower, this.scieloEnabled);

                if (allowedChildren.length > 0) {
                    childrenWrap.appendChild(this._createInsertSlot(xmlEl, 0));
                }

                if (childEls.length === 0) {
                    // Empty container (newly created or empty section): show (vacío)
                    const textVal = (xmlEl.textContent || '').trim();
                    if (textVal !== '') {
                        const editable = this._createMixedEditableArea(xmlEl, depth, box);
                        childrenWrap.appendChild(editable);
                    } else {
                        const emptyHint = document.createElement('div');
                        emptyHint.className = 'xe-editable is-empty-placeholder';
                        emptyHint.textContent = this.t('emptyPlaceholder', '(vacío)');
                        if (Schema.isMixedContentTag(tagLower) || !Schema.ELEMENTS[tagLower]) {
                            emptyHint.addEventListener('click', (e) => {
                                e.stopPropagation();
                                this._enterEditMode(xmlEl, box, emptyHint, false);
                            });
                        }
                        childrenWrap.appendChild(emptyHint);
                    }
                } else {
                    childEls.forEach((childEl, idx) => {
                        childrenWrap.appendChild(this._renderElementNode(childEl, depth + 1));
                        if (allowedChildren.length > 0) {
                            childrenWrap.appendChild(this._createInsertSlot(xmlEl, idx + 1));
                        }
                    });
                }

                box.appendChild(childrenWrap);
            }

            return box;
        }

        _createTagTab(xmlEl, selfClosing) {
            const tab = document.createElement('div');
            tab.className = 'xe-tag-tab';

            const fullText = this._formatTagLabel(xmlEl, selfClosing);
            const span = document.createElement('span');
            span.className = 'xe-tag-text';
            span.textContent = fullText;
            span.title = fullText;
            tab.appendChild(span);

            tab.appendChild(this._createMenuButton(xmlEl));
            return tab;
        }

        _createMenuButton(xmlEl) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'xe-menu-trigger';
            btn.innerHTML = '<i class="fa-solid fa-ellipsis-vertical" aria-hidden="true"></i>';
            btn.setAttribute('aria-label', xmlEl.nodeName);
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                this._commitActiveEdit();
                this._openNodePopover(xmlEl, btn);
            });
            return btn;
        }

        _renderEmptyPillNode(xmlEl, depth, uid) {
            const pill = document.createElement('div');
            pill.className = `xe-node-empty xe-depth-${depth % 10} xe-tag-${xmlEl.nodeName.toLowerCase()}`;
            pill.dataset.xeUid = uid;
            pill.dataset.xeTag = xmlEl.nodeName;

            const span = document.createElement('span');
            span.className = 'xe-empty-tag-text';
            span.textContent = this._formatTagLabel(xmlEl, true);
            pill.appendChild(span);
            pill.appendChild(this._createMenuButton(xmlEl));
            return pill;
        }

        _renderGraphicNode(xmlEl, depth, uid) {
            const box = document.createElement('div');
            box.className = `xe-node xe-node-graphic xe-depth-${depth % 10} xe-tag-${xmlEl.nodeName.toLowerCase()}`;
            box.dataset.xeUid = uid;
            box.dataset.xeTag = xmlEl.nodeName;

            box.appendChild(this._createTagTab(xmlEl, true));
            this._attachCollapseControls(box, xmlEl, uid);

            const href = xmlEl.getAttributeNS(NS.xlink, 'href') || xmlEl.getAttribute('xlink:href') || xmlEl.getAttribute('href') || '';
            const preview = document.createElement('div');
            preview.className = 'xe-graphic-preview';

            if (href) {
                const img = document.createElement('img');
                img.className = 'xe-graphic-img';
                img.src = href.startsWith('http://') || href.startsWith('https://') || href.startsWith('data:')
                    ? href
                    : (this.imageBaseUrl + encodeURIComponent(href));
                img.alt = href;
                img.loading = 'lazy';
                preview.appendChild(img);

                const cap = document.createElement('div');
                cap.className = 'xe-graphic-caption';
                cap.textContent = href;
                preview.appendChild(cap);
            } else {
                const empty = document.createElement('span');
                empty.className = 'xe-editable is-empty-placeholder';
                empty.textContent = this.t('emptyPlaceholder', '(vacío)');
                preview.appendChild(empty);
            }

            box.appendChild(preview);
            return box;
        }

        _renderAtomicMathNode(xmlEl, depth, uid) {
            const box = document.createElement('div');
            box.className = `xe-node xe-node-atomic xe-depth-${depth % 10} xe-tag-math`;
            box.dataset.xeUid = uid;
            box.dataset.xeTag = xmlEl.nodeName;

            box.appendChild(this._createTagTab(xmlEl, false));
            this._attachCollapseControls(box, xmlEl, uid);

            const body = document.createElement('div');
            body.className = 'xe-atomic-body';

            const badge = document.createElement('span');
            badge.className = 'xe-atomic-badge';
            badge.innerHTML = '<i class="fa-solid fa-square-root-variable me-1" aria-hidden="true"></i>' +
                this._escapeHtml(this.t('mathAtomicLabel', 'Fórmula MathML'));
            body.appendChild(badge);

            const renderWrap = document.createElement('span');
            renderWrap.className = 'xe-math-render';
            try {
                // Clone MathML into HTML namespace for native browser MathML rendering
                const mathHtml = this._serializeXmlNode(xmlEl)
                    .replace(/<(\/?)mml:/g, '<$1')
                    .replace(/<math\b/, '<math xmlns="http://www.w3.org/1998/Math/MathML"');
                const parsed = new DOMParser().parseFromString(mathHtml, 'application/xml');
                if (!parsed.querySelector('parsererror') && parsed.documentElement) {
                    renderWrap.appendChild(document.importNode(parsed.documentElement, true));
                } else {
                    renderWrap.textContent = (xmlEl.textContent || '').trim();
                }
            } catch (e) {
                renderWrap.textContent = (xmlEl.textContent || '').trim();
            }
            body.appendChild(renderWrap);
            box.appendChild(body);
            return box;
        }

        // ==================== Visual Table Rendering (Decision #5) ====================

        _renderVisualTableNode(tableXmlEl, depth, uid) {
            const box = document.createElement('div');
            box.className = `xe-node xe-depth-${depth % 10} xe-tag-table`;
            box.dataset.xeUid = uid;
            box.dataset.xeTag = tableXmlEl.nodeName;

            box.appendChild(this._createTagTab(tableXmlEl, false));
            this._attachCollapseControls(box, tableXmlEl, uid);

            const wrap = document.createElement('div');
            wrap.className = 'xe-visual-table-wrap';

            const htmlTable = document.createElement('table');
            htmlTable.className = 'xe-visual-table';

            const renderRowGroup = (groupEl, groupTag) => {
                const htmlSection = document.createElement(groupTag);
                const rows = Array.from(groupEl.children).filter((c) => c.nodeName.toLowerCase() === 'tr');
                rows.forEach((trXml) => {
                    const htmlTr = document.createElement('tr');
                    htmlTr.dataset.xeUid = this._getNodeUid(trXml);

                    const cells = Array.from(trXml.children).filter((c) => {
                        const cn = c.nodeName.toLowerCase();
                        return cn === 'th' || cn === 'td';
                    });

                    cells.forEach((cellXml) => {
                        const cellTag = cellXml.nodeName.toLowerCase();
                        const htmlCell = document.createElement(cellTag);
                        htmlCell.dataset.xeUid = this._getNodeUid(cellXml);
                        htmlCell.dataset.xeTag = cellXml.nodeName;

                        ['colspan', 'rowspan', 'align', 'valign'].forEach((a) => {
                            const val = cellXml.getAttribute(a);
                            if (val) htmlCell.setAttribute(a, val);
                        });

                        // Compact corner tag + ⋮ menu for this cell
                        const corner = document.createElement('div');
                        corner.className = 'xe-cell-corner-menu';
                        const mini = document.createElement('span');
                        mini.className = 'xe-cell-tag-mini';
                        mini.textContent = cellTag;
                        corner.appendChild(mini);
                        corner.appendChild(this._createMenuButton(cellXml));
                        htmlCell.appendChild(corner);

                        // Cell content: inline WYSIWYG if simple/mixed, else nested nodes
                        if (Schema.canEditInlineText(cellXml)) {
                            const editable = this._createMixedEditableArea(cellXml, depth + 2, htmlCell);
                            htmlCell.appendChild(editable);
                        } else {
                            const childEls = Array.from(cellXml.children);
                            if (childEls.length === 1 && childEls[0].nodeName.toLowerCase() === 'p' && Schema.canEditInlineText(childEls[0])) {
                                // Single <p> inside cell: edit the <p> directly for smooth UX!
                                const editable = this._createMixedEditableArea(childEls[0], depth + 2, htmlCell);
                                htmlCell.appendChild(editable);
                            } else {
                                childEls.forEach((ch) => {
                                    htmlCell.appendChild(this._renderElementNode(ch, depth + 2));
                                });
                            }
                        }

                        htmlTr.appendChild(htmlCell);
                    });

                    // Row action gutter (⋮ for <tr>)
                    const handleTd = document.createElement('td');
                    handleTd.className = 'xe-row-handle-cell';
                    handleTd.title = '<tr>';
                    handleTd.appendChild(this._createMenuButton(trXml));
                    htmlTr.appendChild(handleTd);

                    htmlSection.appendChild(htmlTr);
                });
                htmlTable.appendChild(htmlSection);
            };

            const directChildren = Array.from(tableXmlEl.children);
            const hasSections = directChildren.some((c) => ['thead', 'tbody', 'tfoot'].includes(c.nodeName.toLowerCase()));
            if (hasSections) {
                directChildren.forEach((ch) => {
                    const cn = ch.nodeName.toLowerCase();
                    if (cn === 'thead' || cn === 'tbody' || cn === 'tfoot') {
                        renderRowGroup(ch, cn);
                    }
                });
            } else {
                renderRowGroup(tableXmlEl, 'tbody');
            }

            wrap.appendChild(htmlTable);
            box.appendChild(wrap);
            return box;
        }

        // ==================== Mixed Content & Inline WYSIWYG ====================

        _createMixedEditableArea(xmlEl, depth, hostBoxEl) {
            const editable = document.createElement('div');
            editable.className = 'xe-editable';
            const inlineMap = new Map();
            this._populateMixedContent(xmlEl, editable, depth, inlineMap);

            const isEmpty = editable.childNodes.length === 0 || (editable.textContent.trim() === '' && !editable.querySelector('.xe-inline-box, .xe-node-empty, .xe-node-atomic'));
            if (isEmpty) {
                editable.classList.add('is-empty-placeholder');
                editable.textContent = this.t('emptyPlaceholder', '(vacío)');
            }

            editable.addEventListener('click', (e) => {
                if (e.target.closest('.xe-inline-box') || e.target.closest('.xe-menu-trigger')) {
                    return;
                }
                e.stopPropagation();
                if (this._activeEdit && this._activeEdit.editableEl === editable) {
                    return;
                }
                this._enterEditMode(xmlEl, hostBoxEl, editable, false, inlineMap);
            });

            return editable;
        }

        _populateMixedContent(xmlNode, htmlTarget, depth, inlineMap) {
            for (let i = 0; i < xmlNode.childNodes.length; i++) {
                const ch = xmlNode.childNodes[i];
                if (ch.nodeType === 3 || ch.nodeType === 4) {
                    htmlTarget.appendChild(document.createTextNode(ch.nodeValue || ''));
                } else if (ch.nodeType === 1) {
                    const tagLower = ch.nodeName.toLowerCase();
                    if (Schema.isInlineWysiwygTag(tagLower)) {
                        const fmtEl = this._createWysiwygHtmlTag(tagLower);
                        this._populateMixedContent(ch, fmtEl, depth, inlineMap);
                        htmlTarget.appendChild(fmtEl);
                    } else if (Schema.isInlineElementTag(tagLower)) {
                        // Exception: links (<ext-link>, <xref>, <uri>, <email>) render as dashed inline boxes!
                        const inlineBox = this._renderInlineElementBox(ch, depth + 1);
                        const boxUid = this._getNodeUid(ch);
                        inlineBox.dataset.xeInlineUid = boxUid;
                        inlineMap.set(boxUid, ch);
                        htmlTarget.appendChild(inlineBox);
                    } else if (tagLower === 'break') {
                        htmlTarget.appendChild(document.createElement('br'));
                    } else {
                        // Inline atomic / graphic / named-content fallback preserved as protected token
                        const tokenUid = this._getNodeUid(ch);
                        inlineMap.set(tokenUid, ch);
                        const span = document.createElement('span');
                        span.className = `xe-inline-box xe-depth-${(depth + 1) % 10}`;
                        span.contentEditable = 'false';
                        span.dataset.xeInlineUid = tokenUid;
                        const txt = document.createElement('span');
                        txt.className = 'xe-inline-content';
                        txt.textContent = (ch.textContent || '').trim() || `<${ch.nodeName}/>`;
                        span.appendChild(txt);
                        const pill = document.createElement('span');
                        pill.className = 'xe-inline-pill';
                        const pt = document.createElement('span');
                        pt.className = 'xe-inline-pill-text';
                        pt.textContent = `<${ch.nodeName}>`;
                        pill.appendChild(pt);
                        pill.appendChild(this._createMenuButton(ch));
                        span.appendChild(pill);
                        htmlTarget.appendChild(span);
                    }
                }
            }
        }

        _createWysiwygHtmlTag(jatsTag) {
            switch (jatsTag) {
                case 'bold': return document.createElement('strong');
                case 'italic': return document.createElement('em');
                case 'underline': return document.createElement('u');
                case 'sup': return document.createElement('sup');
                case 'sub': return document.createElement('sub');
                case 'monospace': return document.createElement('code');
                case 'sc': {
                    const s = document.createElement('span');
                    s.className = 'xe-sc';
                    return s;
                }
                default: return document.createElement('span');
            }
        }

        _renderInlineElementBox(xmlEl, depth) {
            const uid = this._getNodeUid(xmlEl);
            const wrap = document.createElement('span');
            wrap.className = `xe-inline-box xe-depth-${depth % 10} xe-tag-${xmlEl.nodeName.toLowerCase()}`;
            wrap.contentEditable = 'false';
            wrap.dataset.xeUid = uid;
            wrap.dataset.xeTag = xmlEl.nodeName;

            const contentSpan = document.createElement('span');
            contentSpan.className = 'xe-inline-content';
            const innerMap = new Map();
            this._populateMixedContent(xmlEl, contentSpan, depth + 1, innerMap);
            if (contentSpan.textContent.trim() === '') {
                contentSpan.classList.add('is-empty-placeholder');
                contentSpan.textContent = this.t('emptyPlaceholder', '(vacío)');
            }

            contentSpan.addEventListener('click', (e) => {
                e.stopPropagation();
                if (this._activeEdit && this._activeEdit.editableEl === contentSpan) return;
                this._enterEditMode(xmlEl, wrap, contentSpan, true, innerMap);
            });

            const tagLower = xmlEl.nodeName.toLowerCase();
            const isCompactLink = (tagLower === 'ext-link' || tagLower === 'xref' || tagLower === 'uri');
            const fullTag = this._formatTagLabel(xmlEl, false);

            const pill = document.createElement('span');
            pill.className = 'xe-inline-pill' + (isCompactLink ? ' xe-inline-pill-compact' : '');
            if (!isCompactLink) {
                const pillText = document.createElement('span');
                pillText.className = 'xe-inline-pill-text';
                pillText.textContent = fullTag;
                pillText.title = fullTag;
                pill.appendChild(pillText);
            }
            const menuBtn = this._createMenuButton(xmlEl);
            menuBtn.title = fullTag;
            pill.appendChild(menuBtn);

            wrap.appendChild(contentSpan);
            wrap.appendChild(pill);
            return wrap;
        }

        _enterEditMode(xmlEl, hostBoxEl, editableEl, isInlineBox, inlineMap) {
            this._commitActiveEdit();
            this._hidePopover();

            const wasPlaceholder = editableEl.classList.contains('is-empty-placeholder');
            if (wasPlaceholder) {
                editableEl.classList.remove('is-empty-placeholder');
                editableEl.textContent = '';
            }

            editableEl.contentEditable = 'true';
            hostBoxEl.classList.add('is-editing');

            // Create WYSIWYG toolbar overlaid on top-right tag tab (or floating above inline boxes)
            const toolbar = this._createWysiwygToolbar(editableEl);
            hostBoxEl.appendChild(toolbar);

            if (isInlineBox && this.elMain) {
                const containerRect = this.elMain.getBoundingClientRect();
                const barRect = toolbar.getBoundingClientRect();
                if (barRect.right > containerRect.right - 8) {
                    toolbar.classList.add('is-align-right');
                }
                if (barRect.top < containerRect.top + 4) {
                    toolbar.classList.add('is-below');
                }
            }

            this._activeEdit = {
                xmlEl,
                hostBoxEl,
                editableEl,
                toolbarEl: toolbar,
                isInlineBox: !!isInlineBox,
                inlineMap: inlineMap || new Map(),
                originalInnerXml: this._serializeInnerXml(xmlEl),
            };

            editableEl.focus();
            // Place caret at end if empty
            if (wasPlaceholder) {
                const range = document.createRange();
                range.selectNodeContents(editableEl);
                range.collapse(false);
                const sel = window.getSelection();
                sel.removeAllRanges();
                sel.addRange(range);
            }

            const onDocMouseDown = (e) => {
                if (!this._activeEdit) return;
                if (hostBoxEl.contains(e.target) || toolbar.contains(e.target)) return;
                this._commitActiveEdit();
            };
            this._activeEdit._outsideHandler = onDocMouseDown;
            setTimeout(() => document.addEventListener('mousedown', onDocMouseDown), 0);
        }

        _createWysiwygToolbar(editableEl) {
            const bar = document.createElement('div');
            bar.className = 'xe-wysiwyg-bar';
            bar.setAttribute('role', 'toolbar');

            const buttons = [
                { cmd: 'bold', html: '<strong>B</strong>', title: this.t('wysiwygBold', 'Negrita (<bold>)') },
                { cmd: 'italic', html: '<em>I</em>', title: this.t('wysiwygItalic', 'Cursiva (<italic>)') },
                { cmd: 'underline', html: '<u>U</u>', title: this.t('wysiwygUnderline', 'Subrayado (<underline>)') },
                { cmd: 'superscript', html: 'x<sup>2</sup>', title: this.t('wysiwygSup', 'Superíndice (<sup>)') },
                { cmd: 'subscript', html: 'x<sub>2</sub>', title: this.t('wysiwygSub', 'Subíndice (<sub>)') },
                { cmd: 'monospace', html: '&lt;/&gt;', title: this.t('wysiwygMonospace', 'Monoespaciado (<monospace>)') },
            ];

            buttons.forEach((b) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'xe-wbtn';
                btn.innerHTML = b.html;
                btn.title = b.title;
                btn.addEventListener('mousedown', (e) => {
                    e.preventDefault(); // preserve selection inside contenteditable
                    e.stopPropagation();
                    this._applyWysiwygCommand(b.cmd, editableEl);
                });
                bar.appendChild(btn);
            });

            const sep = document.createElement('span');
            sep.className = 'xe-wbtn-sep';
            bar.appendChild(sep);

            const closeBtn = document.createElement('button');
            closeBtn.type = 'button';
            closeBtn.className = 'xe-wbtn xe-wbtn-close';
            closeBtn.innerHTML = '&times;';
            closeBtn.title = this.t('wysiwygDone', 'Salir de edición (Esc)');
            closeBtn.addEventListener('mousedown', (e) => {
                e.preventDefault();
                e.stopPropagation();
                this._commitActiveEdit();
            });
            bar.appendChild(closeBtn);

            return bar;
        }

        _applyWysiwygCommand(cmd, editableEl) {
            editableEl.focus();
            if (cmd === 'monospace') {
                this._toggleInlineWrap(editableEl, 'CODE');
                return;
            }
            try {
                document.execCommand(cmd, false, null);
            } catch (e) {
                console.warn('WYSIWYG command failed:', cmd, e);
            }
        }

        _toggleInlineWrap(editableEl, tagNameUpper) {
            const sel = window.getSelection();
            if (!sel || sel.rangeCount === 0) return;
            const range = sel.getRangeAt(0);
            if (!editableEl.contains(range.commonAncestorContainer)) return;

            // Check if already inside tagNameUpper
            let ancestor = range.commonAncestorContainer;
            if (ancestor.nodeType === 3) ancestor = ancestor.parentNode;
            const existing = ancestor.closest ? ancestor.closest(tagNameUpper.toLowerCase()) : null;
            if (existing && editableEl.contains(existing)) {
                const parent = existing.parentNode;
                while (existing.firstChild) {
                    parent.insertBefore(existing.firstChild, existing);
                }
                parent.removeChild(existing);
                return;
            }

            if (range.collapsed) return;
            const wrapper = document.createElement(tagNameUpper.toLowerCase());
            try {
                wrapper.appendChild(range.extractContents());
                range.insertNode(wrapper);
                sel.removeAllRanges();
                const nextRange = document.createRange();
                nextRange.selectNodeContents(wrapper);
                sel.addRange(nextRange);
            } catch (e) {
                console.warn('Wrap selection failed:', e);
            }
        }

        _commitActiveEdit() {
            if (!this._activeEdit) return;
            const edit = this._activeEdit;
            this._activeEdit = null;

            if (edit._outsideHandler) {
                document.removeEventListener('mousedown', edit._outsideHandler);
            }

            const newInnerXml = this._htmlEditableToJatsXml(edit.editableEl, edit.inlineMap);

            edit.editableEl.contentEditable = 'false';
            edit.hostBoxEl.classList.remove('is-editing');
            if (edit.toolbarEl && edit.toolbarEl.parentNode) {
                edit.toolbarEl.parentNode.removeChild(edit.toolbarEl);
            }

            const changed = this._canonicalizeInnerXml(edit.originalInnerXml) !== this._canonicalizeInnerXml(newInnerXml);
            if (changed) {
                const parsedNodes = this._parseFragmentIntoDoc(newInnerXml);
                if (parsedNodes !== null) {
                    // Record patch BEFORE mutating DOM if needed, or compute xpath (xpath depends on structure, not inner text)
                    this.recordEditContent(edit.xmlEl, edit.originalInnerXml, newInnerXml);
                    while (edit.xmlEl.firstChild) {
                        edit.xmlEl.removeChild(edit.xmlEl.firstChild);
                    }
                    parsedNodes.forEach((n) => edit.xmlEl.appendChild(n));
                }
            }

            // Re-render current tab cleanly to normalize DOM & inline boxes
            if (changed) {
                const scrollTop = this.elMain.scrollTop;
                this.render();
                this.elMain.scrollTop = scrollTop;
            } else {
                const isEmpty = edit.editableEl.textContent.trim() === '' && !edit.editableEl.querySelector('.xe-inline-box');
                if (isEmpty) {
                    edit.editableEl.classList.add('is-empty-placeholder');
                    edit.editableEl.textContent = this.t('emptyPlaceholder', '(vacío)');
                }
            }
        }

        /**
         * Safely converts edited contenteditable HTML back into strict JATS inline XML.
         * Preserves protected inline boxes verbatim and strips any unsafe/disallowed HTML.
         */
        _htmlEditableToJatsXml(rootEl, inlineMap) {
            const walk = (node) => {
                let out = '';
                for (let i = 0; i < node.childNodes.length; i++) {
                    const ch = node.childNodes[i];
                    if (ch.nodeType === 3) {
                        out += this._escapeXmlText(ch.nodeValue || '');
                    } else if (ch.nodeType === 1) {
                        // Protected inline XML element box (<ext-link>, <xref>, <uri>, etc.)
                        if (ch.dataset && ch.dataset.xeInlineUid && inlineMap.has(ch.dataset.xeInlineUid)) {
                            out += this._serializeXmlNode(inlineMap.get(ch.dataset.xeInlineUid));
                            continue;
                        }
                        if (ch.classList && (ch.classList.contains('xe-wysiwyg-bar') || ch.classList.contains('xe-tag-tab'))) {
                            continue;
                        }
                        const tag = ch.tagName.toLowerCase();
                        if (tag === 'strong' || tag === 'b') {
                            const inner = walk(ch);
                            if (inner !== '') out += `<bold>${inner}</bold>`;
                        } else if (tag === 'em' || tag === 'i') {
                            const inner = walk(ch);
                            if (inner !== '') out += `<italic>${inner}</italic>`;
                        } else if (tag === 'u') {
                            const inner = walk(ch);
                            if (inner !== '') out += `<underline>${inner}</underline>`;
                        } else if (tag === 'sup') {
                            const inner = walk(ch);
                            if (inner !== '') out += `<sup>${inner}</sup>`;
                        } else if (tag === 'sub') {
                            const inner = walk(ch);
                            if (inner !== '') out += `<sub>${inner}</sub>`;
                        } else if (tag === 'code') {
                            const inner = walk(ch);
                            if (inner !== '') out += `<monospace>${inner}</monospace>`;
                        } else if (tag === 'span' && ch.classList.contains('xe-sc')) {
                            const inner = walk(ch);
                            if (inner !== '') out += `<sc>${inner}</sc>`;
                        } else if (tag === 'br') {
                            // Ignore trailing browser <br> inside contenteditable
                            if (ch.nextSibling) {
                                out += '<break/>';
                            }
                        } else if (tag === 'div' || tag === 'p') {
                            const inner = walk(ch);
                            if (inner !== '') {
                                if (out !== '' && !out.endsWith(' ') && !out.endsWith('<break/>')) {
                                    out += ' ';
                                }
                                out += inner;
                            }
                        } else {
                            // Strip unknown HTML wrapper while keeping inner text safely
                            out += walk(ch);
                        }
                    }
                }
                return out;
            };
            return walk(rootEl).replace(/\u00A0/g, ' ');
        }

        // ==================== Hover Insertion Slots (+) & Modal ====================

        _createInsertSlot(parentEl, position) {
            const slot = document.createElement('div');
            slot.className = 'xe-insert-slot';

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'xe-insert-btn';
            btn.textContent = '+';
            btn.title = this.t('insertHereTitle', 'Insertar elemento aquí') + ` (<${parentEl.nodeName}>)`;
            btn.setAttribute('aria-label', btn.title);
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                this._commitActiveEdit();
                this._openInsertModal(parentEl, position);
            });

            slot.appendChild(btn);
            return slot;
        }

        _openInsertModal(parentEl, position) {
            this._hidePopover();
            this._insertContext = { parentEl, position };

            const allowed = Schema.getAllowedChildren(parentEl.nodeName.toLowerCase(), this.scieloEnabled);
            this.elInsertTagSelect.innerHTML = '';

            if (allowed.length === 0) {
                const opt = document.createElement('option');
                opt.value = '';
                opt.textContent = this.t('insertNoAllowedTags', 'No hay elementos permitidos en esta posición');
                this.elInsertTagSelect.appendChild(opt);
                this.elInsertCreateBtn.disabled = true;
            } else {
                allowed.forEach((tagName) => {
                    const opt = document.createElement('option');
                    opt.value = tagName;
                    opt.textContent = `<${tagName}>`;
                    this.elInsertTagSelect.appendChild(opt);
                });
                this.elInsertCreateBtn.disabled = false;
            }

            this.elInsertParentInfo.textContent = `<${parentEl.nodeName}> · #${position + 1}`;
            this._renderInsertModalAttrs();

            if (typeof this.elInsertDialog.showModal === 'function') {
                this.elInsertDialog.showModal();
            } else {
                this.elInsertDialog.setAttribute('open', 'open');
            }
        }

        _renderInsertModalAttrs() {
            this.elInsertAttrsList.innerHTML = '';
            const tag = this.elInsertTagSelect.value;
            if (!tag) {
                this.elInsertAttrsSection.style.display = 'none';
                return;
            }

            const allowedAttrs = Schema.getAllowedAttributes(tag, this.scieloEnabled);
            const names = Object.keys(allowedAttrs);
            if (names.length === 0) {
                this.elInsertAttrsSection.style.display = 'none';
                return;
            }
            this.elInsertAttrsSection.style.display = '';

            names.forEach((attrName) => {
                const spec = allowedAttrs[attrName];
                const row = document.createElement('div');
                row.className = 'xe-attr-row';
                row.style.gridTemplateColumns = '130px 1fr';

                const lbl = document.createElement('label');
                lbl.className = 'xe-attr-name';
                lbl.textContent = attrName;
                lbl.title = attrName;

                const inputEl = this._buildAttrValueInput(spec, '', true);
                inputEl.dataset.insertAttrName = attrName;

                row.appendChild(lbl);
                row.appendChild(inputEl);
                this.elInsertAttrsList.appendChild(row);
            });
        }

        _confirmInsertElement() {
            if (!this._insertContext) return;
            const { parentEl, position } = this._insertContext;
            const tag = this.elInsertTagSelect.value;
            if (!tag) return;

            const attrsMap = {};
            this.elInsertAttrsList.querySelectorAll('[data-insert-attr-name]').forEach((ctrl) => {
                const val = (ctrl.value || '').trim();
                if (val !== '') {
                    attrsMap[ctrl.dataset.insertAttrName] = val;
                }
            });

            const newEl = this._createXmlElement(tag);
            Object.keys(attrsMap).forEach((k) => {
                this._setXmlAttribute(newEl, k, attrsMap[k]);
            });

            const childEls = Array.from(parentEl.children);
            if (position < childEls.length) {
                parentEl.insertBefore(newEl, childEls[position]);
            } else {
                parentEl.appendChild(newEl);
            }

            this.recordInsertElement(parentEl, position, newEl, attrsMap);
            this.elInsertDialog.close();

            const scrollTop = this.elMain.scrollTop;
            this.render();
            this.elMain.scrollTop = scrollTop;

            // Flash newly created node
            const newUid = this._getNodeUid(newEl);
            const domEl = this.elCanvas.querySelector(`[data-xe-uid="${newUid}"]`);
            if (domEl) {
                domEl.classList.add('is-flash');
                domEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }

        _createXmlElement(tag) {
            if (tag.includes(':')) {
                const [prefix] = tag.split(':');
                if (NS[prefix]) {
                    return this.xmlDoc.createElementNS(NS[prefix], tag);
                }
            }
            return this.xmlDoc.createElement(tag);
        }

        _setXmlAttribute(el, name, value) {
            if (!name || name === 'xmlns' || name.startsWith('xmlns:')) return;
            if (name.includes(':')) {
                const [prefix] = name.split(':');
                if (NS[prefix]) {
                    el.setAttributeNS(NS[prefix], name, value);
                    return;
                }
            }
            el.setAttribute(name, value);
        }

        _replaceXmlAttributes(el, attrsMap) {
            const existing = [];
            for (let i = 0; i < el.attributes.length; i++) {
                const attr = el.attributes[i];
                if (attr.name === 'xmlns' || attr.name.startsWith('xmlns:')) continue;
                existing.push({ name: attr.name, local: attr.localName, ns: attr.namespaceURI });
            }
            existing.forEach((a) => {
                if (a.ns) {
                    el.removeAttributeNS(a.ns, a.local);
                } else {
                    el.removeAttribute(a.name);
                }
            });
            Object.keys(attrsMap).forEach((k) => {
                this._setXmlAttribute(el, k, attrsMap[k]);
            });
        }

        // ==================== Popover ⋮ Menu (Attributes + Delete) ====================

        _isPopoverOpen() {
            if (!this.elPopover) return false;
            try {
                if (this.elPopover.matches(':popover-open')) return true;
            } catch (e) { /* fallback */ }
            return this.elPopover.classList.contains(':popover-open');
        }

        _showPopoverNear(triggerBtn) {
            if (typeof this.elPopover.showPopover === 'function') {
                try {
                    if (this._isPopoverOpen()) this.elPopover.hidePopover();
                    this.elPopover.showPopover();
                } catch (e) {
                    this.elPopover.classList.add(':popover-open');
                }
            } else {
                this.elPopover.classList.add(':popover-open');
            }

            // Viewport-aware positioning anchored to trigger button
            this.elPopover.style.position = 'fixed';
            this.elPopover.style.inset = 'auto';
            const btnRect = triggerBtn.getBoundingClientRect();
            const popRect = this.elPopover.getBoundingClientRect();
            const pad = 10;

            let left = btnRect.right - popRect.width;
            if (left < pad) left = Math.min(btnRect.left, window.innerWidth - popRect.width - pad);
            if (left < pad) left = pad;

            let top = btnRect.bottom + 4;
            if (top + popRect.height > window.innerHeight - pad) {
                top = Math.max(pad, btnRect.top - popRect.height - 4);
            }

            this.elPopover.style.left = Math.round(left) + 'px';
            this.elPopover.style.top = Math.round(top) + 'px';
        }

        _hidePopover() {
            if (!this.elPopover) return;
            if (typeof this.elPopover.hidePopover === 'function') {
                try {
                    if (this._isPopoverOpen()) this.elPopover.hidePopover();
                } catch (e) { /* ignore */ }
            }
            this.elPopover.classList.remove(':popover-open');
            this._popoverTargetEl = null;
        }

        _openNodePopover(xmlEl, triggerBtn) {
            this._popoverTargetEl = xmlEl;
            this._popoverDraftAttrs = Object.assign({}, this._getAttributesMap(xmlEl));

            const isRootSection = ['front', 'body', 'back'].includes(xmlEl.nodeName.toLowerCase()) &&
                xmlEl.parentNode === this.xmlDoc.documentElement;
            document.getElementById('xe-pop-delete-btn').style.display = isRootSection ? 'none' : '';

            this._renderPopoverContents();
            this._showPopoverNear(triggerBtn);
        }

        _renderPopoverContents() {
            const xmlEl = this._popoverTargetEl;
            if (!xmlEl) return;

            const tag = xmlEl.nodeName;
            const selfClosing = Schema.isEmptyTag(tag) && xmlEl.childNodes.length === 0;
            const attrParts = [tag];
            Object.keys(this._popoverDraftAttrs).forEach((k) => {
                attrParts.push(`${k}="${this._popoverDraftAttrs[k]}"`);
            });
            this.elPopFullTag.textContent = `<${attrParts.join(' ')}${selfClosing ? '/' : ''}>`;

            // Render defined attributes
            this.elPopAttrsList.innerHTML = '';
            const currentNames = Object.keys(this._popoverDraftAttrs);
            if (currentNames.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'text-muted small';
                empty.textContent = this.t('menuNoAttributes', 'Sin atributos definidos.');
                this.elPopAttrsList.appendChild(empty);
            } else {
                currentNames.forEach((attrName) => {
                    const spec = Schema.getAttributeSpec(tag, attrName, this.scieloEnabled);
                    const row = document.createElement('div');
                    row.className = 'xe-attr-row';

                    const nameEl = document.createElement('span');
                    nameEl.className = 'xe-attr-name';
                    nameEl.textContent = attrName;
                    nameEl.title = attrName;

                    const valCtrl = this._buildAttrValueInput(spec, this._popoverDraftAttrs[attrName], false);
                    valCtrl.addEventListener('input', () => {
                        this._popoverDraftAttrs[attrName] = valCtrl.value;
                        this._refreshPopoverHeaderOnly();
                    });
                    valCtrl.addEventListener('change', () => {
                        this._popoverDraftAttrs[attrName] = valCtrl.value;
                        this._refreshPopoverHeaderOnly();
                    });

                    const delBtn = document.createElement('button');
                    delBtn.type = 'button';
                    delBtn.className = 'xe-attr-del-btn';
                    delBtn.title = this.t('menuAttrDeleteTitle', 'Eliminar atributo');
                    delBtn.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';
                    delBtn.addEventListener('click', () => {
                        delete this._popoverDraftAttrs[attrName];
                        this._renderPopoverContents();
                    });

                    row.appendChild(nameEl);
                    row.appendChild(valCtrl);
                    row.appendChild(delBtn);
                    this.elPopAttrsList.appendChild(row);
                });
            }

            // Populate "Add attribute" selector with remaining standard-valid attributes
            const allowedAttrs = Schema.getAllowedAttributes(tag, this.scieloEnabled);
            const remaining = Object.keys(allowedAttrs).filter((k) => !Object.prototype.hasOwnProperty.call(this._popoverDraftAttrs, k));

            this.elPopNewAttrName.innerHTML = '';
            if (remaining.length === 0) {
                this.elPopAddAttrBox.style.display = 'none';
            } else {
                this.elPopAddAttrBox.style.display = '';
                remaining.forEach((attrName) => {
                    const opt = document.createElement('option');
                    opt.value = attrName;
                    opt.textContent = attrName;
                    this.elPopNewAttrName.appendChild(opt);
                });
                this._renderNewAttrValueControl();
            }
        }

        _refreshPopoverHeaderOnly() {
            if (!this._popoverTargetEl) return;
            const tag = this._popoverTargetEl.nodeName;
            const selfClosing = Schema.isEmptyTag(tag) && this._popoverTargetEl.childNodes.length === 0;
            const attrParts = [tag];
            Object.keys(this._popoverDraftAttrs).forEach((k) => {
                attrParts.push(`${k}="${this._popoverDraftAttrs[k]}"`);
            });
            this.elPopFullTag.textContent = `<${attrParts.join(' ')}${selfClosing ? '/' : ''}>`;
        }

        _renderNewAttrValueControl() {
            this.elPopNewAttrValWrap.innerHTML = '';
            if (!this._popoverTargetEl) return;
            const attrName = this.elPopNewAttrName.value;
            if (!attrName) return;
            const spec = Schema.getAttributeSpec(this._popoverTargetEl.nodeName, attrName, this.scieloEnabled);
            const ctrl = this._buildAttrValueInput(spec, '', false);
            ctrl.id = 'xe-pop-new-attr-val';
            this.elPopNewAttrValWrap.appendChild(ctrl);
        }

        _buildAttrValueInput(spec, currentValue, includeEmptyOption) {
            if (spec && spec.type === 'enum' && Array.isArray(spec.values) && spec.values.length > 0) {
                const select = document.createElement('select');
                select.className = 'form-select form-select-sm';
                if (includeEmptyOption) {
                    const emptyOpt = document.createElement('option');
                    emptyOpt.value = '';
                    emptyOpt.textContent = '—';
                    select.appendChild(emptyOpt);
                }
                let matched = false;
                spec.values.forEach((v) => {
                    const opt = document.createElement('option');
                    opt.value = v;
                    opt.textContent = v;
                    if (v === currentValue) {
                        opt.selected = true;
                        matched = true;
                    }
                    select.appendChild(opt);
                });
                if (currentValue && !matched) {
                    const customOpt = document.createElement('option');
                    customOpt.value = currentValue;
                    customOpt.textContent = currentValue;
                    customOpt.selected = true;
                    select.appendChild(customOpt);
                }
                return select;
            }
            const input = document.createElement('input');
            input.type = 'text';
            input.className = 'form-control form-control-sm';
            input.value = currentValue || '';
            input.placeholder = this.t('menuAttrValue', 'Valor');
            return input;
        }

        _addDraftAttribute() {
            const attrName = this.elPopNewAttrName.value;
            if (!attrName) return;
            const valCtrl = document.getElementById('xe-pop-new-attr-val');
            const val = valCtrl ? valCtrl.value : '';
            this._popoverDraftAttrs[attrName] = val;
            this._renderPopoverContents();
        }

        _applyPopoverAttributes() {
            const xmlEl = this._popoverTargetEl;
            if (!xmlEl) return;

            const oldAttrs = this._getAttributesMap(xmlEl);
            const newAttrs = this._canonicalAttrs(this._popoverDraftAttrs);
            const innerBefore = this._serializeInnerXml(xmlEl);

            const changed = this.recordEditAttrs(xmlEl, oldAttrs, newAttrs, innerBefore);
            if (changed) {
                this._replaceXmlAttributes(xmlEl, newAttrs);
                const scrollTop = this.elMain.scrollTop;
                this._hidePopover();
                this.render();
                this.elMain.scrollTop = scrollTop;
            } else {
                this._hidePopover();
            }
        }

        _deletePopoverTarget() {
            const xmlEl = this._popoverTargetEl;
            if (!xmlEl || !xmlEl.parentNode) return;
            const confirmMsg = this.t('menuDeleteConfirm', '¿Eliminar este elemento y todo su contenido?') + `\n\n<${xmlEl.nodeName}>`;
            if (!window.confirm(confirmMsg)) {
                return;
            }

            this.recordDeleteElement(xmlEl);
            xmlEl.parentNode.removeChild(xmlEl);

            const scrollTop = this.elMain.scrollTop;
            this._hidePopover();
            this.render();
            this.elMain.scrollTop = scrollTop;
        }

        // ==================== Change History Tab ====================

        _renderHistoryTab() {
            if (this.patches.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'xe-empty-state';
                empty.innerHTML = '<i class="fa-solid fa-clock-rotate-left fa-2x mb-2 d-block opacity-50" aria-hidden="true"></i>' +
                    this._escapeHtml(this.t('historyEmpty', 'No hay modificaciones XML registradas en esta sesión.'));
                this.elCanvas.appendChild(empty);
                return;
            }

            const list = document.createElement('div');
            list.className = 'xe-history-list';

            const opLabels = {
                edit_content: this.t('historyOpEditContent', 'Editar contenido'),
                edit_attrs: this.t('historyOpEditAttrs', 'Editar atributos'),
                insert_element: this.t('historyOpInsert', 'Nuevo elemento'),
                delete_element: this.t('historyOpDelete', 'Eliminar elemento'),
            };

            const reasonLabels = {
                xpath_not_found: this.t('historyReasonXpathNotFound', 'El nodo ya no existe en el documento origen (XPath no encontrado).'),
                multiple_nodes: this.t('historyReasonMultipleNodes', 'El XPath coincide con múltiples nodos.'),
                tag_mismatch: this.t('historyReasonTagMismatch', 'La etiqueta del nodo en origen ya no coincide.'),
                content_changed: this.t('historyReasonContentChanged', 'El contenido original cambió en el documento origen.'),
                attrs_changed: this.t('historyReasonAttrsChanged', 'Los atributos originales cambiaron en el documento origen.'),
                position_out_of_range: this.t('historyReasonPositionOutOfRange', 'La posición de inserción quedó fuera de rango.'),
                invalid_xml: this.t('historyReasonInvalidXml', 'Fragmento XML no válido.'),
                invalid_tag: this.t('historyReasonInvalidTag', 'Nombre de etiqueta no válido.'),
            };

            this.patches.forEach((patch, idx) => {
                const status = patch.status || 'pending';
                const card = document.createElement('div');
                card.className = `xe-history-card status-${status}`;

                const head = document.createElement('div');
                head.className = 'xe-history-head';

                const meta = document.createElement('div');
                meta.className = 'xe-history-meta';

                const statusBadge = document.createElement('span');
                statusBadge.className = `xe-badge xe-badge-${status}`;
                if (status === 'applied') {
                    statusBadge.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i> ' + this._escapeHtml(this.t('historyStatusApplied', 'Aplicado'));
                } else if (status === 'invalid') {
                    statusBadge.innerHTML = '<i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> ' + this._escapeHtml(this.t('historyStatusInvalid', 'Inválido'));
                } else {
                    statusBadge.innerHTML = '<i class="fa-solid fa-clock" aria-hidden="true"></i> ' + this._escapeHtml(this.t('historyStatusPending', 'Pendiente de guardar'));
                }
                meta.appendChild(statusBadge);

                const opBadge = document.createElement('span');
                opBadge.className = 'xe-badge xe-badge-op';
                opBadge.textContent = opLabels[patch.op] || patch.op;
                meta.appendChild(opBadge);

                const secBadge = document.createElement('span');
                secBadge.className = 'xe-badge xe-badge-sec';
                secBadge.textContent = `${patch.section || 'body'} · <${patch.tag || '?'}>`;
                meta.appendChild(secBadge);

                const actions = document.createElement('div');
                actions.className = 'd-flex align-items-center gap-2';

                const targetXpath = patch.op === 'insert_element' ? patch.parentXpath : patch.xpath;
                if (targetXpath && patch.op !== 'delete_element') {
                    const locBtn = document.createElement('button');
                    locBtn.type = 'button';
                    locBtn.className = 'btn btn-xs btn-sm btn-outline-secondary py-0 px-2';
                    locBtn.innerHTML = '<i class="fa-solid fa-crosshairs me-1" aria-hidden="true"></i>' + this._escapeHtml(this.t('historyLocate', 'Localizar'));
                    locBtn.addEventListener('click', () => this._locatePatchNode(patch));
                    actions.appendChild(locBtn);
                }

                const delBtn = document.createElement('button');
                delBtn.type = 'button';
                delBtn.className = 'btn btn-xs btn-sm btn-outline-danger py-0 px-2';
                delBtn.innerHTML = '<i class="fa-solid fa-trash me-1" aria-hidden="true"></i>' + this._escapeHtml(this.t('historyDeletePatch', 'Eliminar'));
                delBtn.addEventListener('click', () => {
                    this.patches.splice(idx, 1);
                    this.setDirty(true);
                    this._updateHistoryBadge();
                    this.render();
                });
                actions.appendChild(delBtn);

                head.appendChild(meta);
                head.appendChild(actions);
                card.appendChild(head);

                const xpathBox = document.createElement('div');
                xpathBox.className = 'xe-history-xpath';
                xpathBox.textContent = patch.op === 'insert_element'
                    ? `${patch.parentXpath}  [#${Number(patch.position || 0) + 1} → <${patch.tag}>]`
                    : (patch.xpath || '');
                card.appendChild(xpathBox);

                if (status === 'invalid' && patch.invalidReason) {
                    const reasonEl = document.createElement('div');
                    reasonEl.className = 'xe-history-reason';
                    reasonEl.textContent = '⚠ ' + (reasonLabels[patch.invalidReason] || patch.invalidReason);
                    card.appendChild(reasonEl);
                }

                // Diff preview
                const diff = document.createElement('div');
                diff.className = 'xe-history-diff';
                if (patch.op === 'edit_content') {
                    diff.innerHTML =
                        `<div class="xe-diff-box xe-diff-old">${this._escapeHtml(patch.originalXml || '(vacío)')}</div>` +
                        `<div class="xe-diff-box xe-diff-new">${this._escapeHtml(patch.newXml || '(vacío)')}</div>`;
                    card.appendChild(diff);
                } else if (patch.op === 'edit_attrs') {
                    diff.innerHTML =
                        `<div class="xe-diff-box xe-diff-old">${this._escapeHtml(JSON.stringify(patch.originalAttrs || {}))}</div>` +
                        `<div class="xe-diff-box xe-diff-new">${this._escapeHtml(JSON.stringify(patch.newAttrs || {}))}</div>`;
                    card.appendChild(diff);
                } else if (patch.op === 'insert_element') {
                    const attrSummary = Object.keys(patch.attrs || {}).map((k) => `${k}="${patch.attrs[k]}"`).join(' ');
                    const preview = `<${patch.tag}${attrSummary ? ' ' + attrSummary : ''}>${patch.contentXml || ''}</${patch.tag}>`;
                    diff.style.gridTemplateColumns = '1fr';
                    diff.innerHTML = `<div class="xe-diff-box xe-diff-new">${this._escapeHtml(preview)}</div>`;
                    card.appendChild(diff);
                } else if (patch.op === 'delete_element') {
                    diff.style.gridTemplateColumns = '1fr';
                    diff.innerHTML = `<div class="xe-diff-box xe-diff-old">&lt;${this._escapeHtml(patch.tag)}&gt;${this._escapeHtml(patch.originalXml || '')}&lt;/${this._escapeHtml(patch.tag)}&gt;</div>`;
                    card.appendChild(diff);
                }

                list.appendChild(card);
            });

            this.elCanvas.appendChild(list);
        }

        _locatePatchNode(patch) {
            const targetXpath = patch.op === 'insert_element' ? patch.parentXpath : patch.xpath;
            const hits = this._evaluateXPath(targetXpath);
            if (!hits.length) {
                this.showFeedback('warning', this.t('historyReasonXpathNotFound', 'El nodo no se encuentra en el documento actual.'));
                return;
            }
            const node = hits[0];
            // Uncollapse all ancestors so located element is visible
            let ancestor = node.parentNode;
            while (ancestor && ancestor.nodeType === 1) {
                this._collapsedUids.delete(this._getNodeUid(ancestor));
                ancestor = ancestor.parentNode;
            }
            const section = this._getSectionForNode(node);
            const uid = this._getNodeUid(node);
            this._collapsedUids.delete(uid);
            this.switchTab(section);
            setTimeout(() => {
                const domEl = this.elCanvas.querySelector(`[data-xe-uid="${uid}"]`);
                if (domEl) {
                    domEl.classList.add('is-flash');
                    domEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
            }, 30);
        }

        // ==================== Save (Option B: Full Pipeline Reconversion) & Reset ====================

        async save() {
            this._commitActiveEdit();
            this._hidePopover();
            this.hideFeedback();

            if (this.directMode) {
                this.showLoading(this.t('savingDirect', 'Guardando fichero XML...'));
                try {
                    const serializer = new XMLSerializer();
                    let serialized = serializer.serializeToString(this.xmlDoc);
                    if (!/^\s*<\?xml\b/i.test(serialized)) {
                        const prolog = this._originalXmlProlog || '<?xml version="1.0" encoding="UTF-8"?>';
                        serialized = prolog + '\n' + serialized;
                    }

                    const formData = new URLSearchParams();
                    formData.set('xml', serialized);
                    if (this.csrfToken) {
                        formData.set('csrfToken', this.csrfToken);
                    }

                    const resp = await fetch(this.saveUrl, {
                        method: 'POST',
                        credentials: 'same-origin',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
                        body: formData.toString(),
                    });

                    const data = await resp.json().catch(() => null);
                    if (!resp.ok || !data || data.status !== 'ok') {
                        throw new Error((data && (data.message || data.error)) || ('HTTP ' + resp.status));
                    }

                    this._loadPayload(data.payload);
                    this.render();
                    this.showFeedback('success', this.t('saveDirectSuccess', 'Fichero XML guardado correctamente.'));
                } catch (err) {
                    console.error('Direct XML save failed:', err);
                    this.showFeedback('danger', this.t('saveError', 'Error al guardar las modificaciones XML') + ': ' + err.message);
                } finally {
                    this.hideLoading();
                }
                return;
            }

            this.showLoading(this.t('reconverting', 'Guardando y reconvirtiendo en el pipeline...'));

            try {
                const formData = new URLSearchParams();
                formData.set('xmlPatches', JSON.stringify(this.patches));

                const resp = await fetch(this.saveUrl, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
                    body: formData.toString(),
                });

                const data = await resp.json().catch(() => null);
                if (!resp.ok || !data || data.status !== 'ok') {
                    throw new Error((data && (data.message || data.error)) || ('HTTP ' + resp.status));
                }

                this._loadPayload(data.payload);
                this.render();

                const invalidCount = this.patches.filter((p) => p.status === 'invalid').length;
                if (invalidCount > 0) {
                    this.showFeedback(
                        'warning',
                        this.t('saveWithInvalidWarning', 'Guardado completado, pero hay modificaciones XML invalidadas. Revise la pestaña Histórico de cambios.') + ` (${invalidCount})`
                    );
                } else {
                    this.showFeedback('success', this.t('saveSuccess', 'Modificaciones XML guardadas y reconvertidas correctamente.'));
                }

                if (window.parent && window.parent !== window) {
                    window.parent.postMessage({
                        type: 'jatsXmlEditorSaved',
                        invalidCount,
                        totalPatches: this.patches.length,
                    }, window.location.origin);
                }
            } catch (err) {
                console.error('Save XML patches failed:', err);
                this.showFeedback('danger', this.t('saveError', 'Error al guardar las modificaciones XML') + ': ' + err.message);
            } finally {
                this.hideLoading();
            }
        }

        async reset() {
            this._commitActiveEdit();
            this._hidePopover();
            if (!window.confirm(this.t('resetConfirm', '¿Eliminar todas las personalizaciones XML y reconvertir el documento desde su estado original?'))) {
                return;
            }

            this.hideFeedback();
            this.showLoading(this.t('reconverting', 'Restableciendo y reconvirtiendo...'));
            try {
                const resp = await fetch(this.engineBaseUrl + '&op=reset_xml_patches', {
                    method: 'POST',
                    credentials: 'same-origin',
                });
                const data = await resp.json().catch(() => null);
                if (!resp.ok || !data || data.status !== 'ok') {
                    throw new Error((data && (data.message || data.error)) || ('HTTP ' + resp.status));
                }
                this._loadPayload(data.payload);
                this.render();
                this.showFeedback('success', this.t('resetSuccess', 'Personalizaciones XML restablecidas correctamente.'));

                if (window.parent && window.parent !== window) {
                    window.parent.postMessage({ type: 'jatsXmlEditorReset' }, window.location.origin);
                }
            } catch (err) {
                console.error('Reset XML patches failed:', err);
                this.showFeedback('danger', this.t('resetError', 'Error al restablecer las modificaciones XML') + ': ' + err.message);
            } finally {
                this.hideLoading();
            }
        }

        requestClose() {
            this._commitActiveEdit();
            if (this.dirty) {
                if (!window.confirm(this.t('unsavedChangesConfirm', 'Hay cambios sin guardar en el editor XML. ¿Desea salir sin guardar?'))) {
                    return;
                }
                this.setDirty(false);
            }
            if (window.parent && window.parent !== window) {
                window.parent.postMessage({ type: 'jatsXmlEditorClose' }, window.location.origin);
            } else {
                window.close();
                if (this.returnUrl) {
                    window.location.href = this.returnUrl;
                }
            }
        }

        _escapeHtml(str) {
            return String(str == null ? '' : str)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        const editor = new JatsXmlEditor(window.XML_EDITOR_CONFIG || {});
        window.jatsXmlEditor = editor;
        editor.init();
    });
})(window);
