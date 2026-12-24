<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{translate key="plugins.generic.jatsWizard.xmlEditor.title"}</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css" crossorigin="anonymous" referrerpolicy="no-referrer" />
    <link href="{$assetsUrl}/css/xml-editor.css?v={$smarty.const.JATSWIZARD_VERSION}" rel="stylesheet">
</head>
<body>
    <div class="xe-app" id="xe-app">
        <!-- Top bar -->
        <header class="xe-topbar">
            <div class="xe-topbar-left">
                <h1 class="xe-title">
                    <i class="fa-solid fa-code" aria-hidden="true"></i>
                    <span>{translate key="plugins.generic.jatsWizard.xmlEditor.title"}</span>
                </h1>
                {if $directMode && $directFileName}
                <span class="xe-standard-badge" title="{$directFileName|escape}">{$directFileName|escape}</span>
                {/if}
                <span class="xe-standard-badge{if $scieloEnabled} is-scielo{/if}" id="xe-standard-badge">
                    {if $scieloEnabled}
                        {translate key="plugins.generic.jatsWizard.xmlEditor.standardScielo"}
                    {else}
                        {translate key="plugins.generic.jatsWizard.xmlEditor.standardJats11"}
                    {/if}
                </span>
                <span class="xe-dirty-badge" id="xe-dirty-badge">
                    <i class="fa-solid fa-circle-dot" aria-hidden="true"></i>
                    <span>{translate key="plugins.generic.jatsWizard.xmlEditor.pendingChangesBadge"}</span>
                </span>
            </div>
            <div class="xe-topbar-actions">
                {if !$directMode}
                <button type="button" class="btn btn-sm btn-outline-warning" id="xe-btn-reset">
                    <i class="fa-solid fa-rotate-left me-1" aria-hidden="true"></i>{translate key="plugins.generic.jatsWizard.xmlEditor.reset"}
                </button>
                {/if}
                <button type="button" class="btn btn-sm btn-primary" id="xe-btn-save">
                    <i class="fa-solid fa-floppy-disk me-1" aria-hidden="true"></i>{translate key="plugins.generic.jatsWizard.xmlEditor.save"}
                </button>
                <button type="button" class="btn btn-sm btn-outline-light" id="xe-btn-close">
                    <i class="fa-solid fa-xmark me-1" aria-hidden="true"></i>{translate key="plugins.generic.jatsWizard.xmlEditor.close"}
                </button>
            </div>
        </header>

        <!-- Section tabs -->
        <nav class="xe-tabs-bar" role="tablist" aria-label="{translate key="plugins.generic.jatsWizard.xmlEditor.title"}">
            <button type="button" class="xe-tab-btn" role="tab" data-tab="front" aria-selected="false">
                <i class="fa-solid fa-id-card" aria-hidden="true"></i>
                {translate key="plugins.generic.jatsWizard.xmlEditor.tabFront"}
            </button>
            <button type="button" class="xe-tab-btn is-active" role="tab" data-tab="body" aria-selected="true">
                <i class="fa-solid fa-file-lines" aria-hidden="true"></i>
                {translate key="plugins.generic.jatsWizard.xmlEditor.tabBody"}
            </button>
            <button type="button" class="xe-tab-btn" role="tab" data-tab="back" aria-selected="false">
                <i class="fa-solid fa-book-bookmark" aria-hidden="true"></i>
                {translate key="plugins.generic.jatsWizard.xmlEditor.tabBack"}
            </button>
            {if !$directMode}
            <button type="button" class="xe-tab-btn" role="tab" data-tab="history" aria-selected="false">
                <i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i>
                {translate key="plugins.generic.jatsWizard.xmlEditor.tabHistory"}
                <span class="xe-tab-count" id="xe-history-count">0</span>
            </button>
            {/if}
            <div class="xe-tabs-tree-tools" id="xe-tabs-tree-tools">
                <button type="button" class="xe-tree-tool-btn" id="xe-btn-expand-all" title="{translate key="plugins.generic.jatsWizard.xmlEditor.expandAll"}">
                    <i class="fa-solid fa-caret-down" aria-hidden="true"></i>
                    <span>{translate key="plugins.generic.jatsWizard.xmlEditor.expandAll"}</span>
                </button>
                <button type="button" class="xe-tree-tool-btn" id="xe-btn-collapse-all" title="{translate key="plugins.generic.jatsWizard.xmlEditor.collapseAll"}">
                    <i class="fa-solid fa-caret-right" aria-hidden="true"></i>
                    <span>{translate key="plugins.generic.jatsWizard.xmlEditor.collapseAll"}</span>
                </button>
            </div>
        </nav>

        <!-- Feedback banner -->
        <div class="xe-feedback" id="xe-feedback" role="status" aria-live="polite">
            <span id="xe-feedback-text"></span>
            <button type="button" class="xe-feedback-close" id="xe-feedback-close" aria-label="Close">&times;</button>
        </div>

        <!-- Main scroll area -->
        <main class="xe-main" id="xe-main">
            <div class="xe-canvas" id="xe-canvas"></div>
        </main>
    </div>

    <!-- Node attributes & actions popover (⋮) -->
    <div id="xe-node-popover" popover="auto">
        <div class="xe-pop-header">
            <div class="xe-pop-header-tag" id="xe-pop-fulltag"></div>
            <button type="button" class="xe-pop-close-btn" id="xe-pop-close-btn"
                    aria-label="{translate key="plugins.generic.jatsWizard.xmlEditor.close"}"
                    title="{translate key="plugins.generic.jatsWizard.xmlEditor.close"}">
                <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
        </div>
        <div class="xe-pop-body">
            <div>
                <div class="xe-pop-section-title">{translate key="plugins.generic.jatsWizard.xmlEditor.menuAttributes"}</div>
                <div id="xe-pop-attrs-list"></div>
            </div>
            <div class="xe-add-attr-box" id="xe-pop-add-attr-box">
                <div class="xe-pop-section-title">{translate key="plugins.generic.jatsWizard.xmlEditor.menuAddAttribute"}</div>
                <div class="xe-add-attr-row">
                    <select class="form-select form-select-sm" id="xe-pop-new-attr-name" style="flex: 1;"></select>
                </div>
                <div class="xe-add-attr-row">
                    <div id="xe-pop-new-attr-val-wrap" style="flex: 1;"></div>
                    <button type="button" class="btn btn-sm btn-outline-primary" id="xe-pop-add-attr-btn">
                        <i class="fa-solid fa-plus" aria-hidden="true"></i> {translate key="plugins.generic.jatsWizard.xmlEditor.menuAttrAddBtn"}
                    </button>
                </div>
            </div>
        </div>
        <div class="xe-pop-footer">
            <button type="button" class="btn btn-sm btn-outline-danger" id="xe-pop-delete-btn">
                <i class="fa-solid fa-trash me-1" aria-hidden="true"></i>{translate key="plugins.generic.jatsWizard.xmlEditor.menuDeleteElement"}
            </button>
            <button type="button" class="btn btn-sm btn-primary" id="xe-pop-apply-btn">
                <i class="fa-solid fa-check me-1" aria-hidden="true"></i>{translate key="plugins.generic.jatsWizard.xmlEditor.menuAttrApplyBtn"}
            </button>
        </div>
    </div>

    <!-- Insert Element Modal (<dialog>) -->
    <dialog class="xe-dialog" id="xe-insert-dialog" aria-labelledby="xe-insert-dialog-title">
        <div class="xe-dialog-header">
            <h1 id="xe-insert-dialog-title">{translate key="plugins.generic.jatsWizard.xmlEditor.insertTitle"}</h1>
            <button type="button" class="btn-close" id="xe-insert-close-x" aria-label="Close"></button>
        </div>
        <div class="xe-dialog-body">
            <div>
                <label class="form-label small fw-semibold mb-1" for="xe-insert-tag-select" id="xe-insert-tag-label">
                    {translate key="plugins.generic.jatsWizard.xmlEditor.insertSelectTag"}
                </label>
                <select class="form-select form-select-sm" id="xe-insert-tag-select" autofocus></select>
                <div class="form-text small text-muted" id="xe-insert-parent-info"></div>
            </div>
            <div id="xe-insert-attrs-section">
                <div class="xe-pop-section-title mb-2">{translate key="plugins.generic.jatsWizard.xmlEditor.insertInitialAttrs"}</div>
                <div id="xe-insert-attrs-list"></div>
            </div>
        </div>
        <div class="xe-dialog-footer">
            <button type="button" class="btn btn-sm btn-secondary" id="xe-insert-cancel-btn">
                {translate key="plugins.generic.jatsWizard.xmlEditor.insertCancelBtn"}
            </button>
            <button type="button" class="btn btn-sm btn-primary" id="xe-insert-create-btn">
                <i class="fa-solid fa-plus me-1" aria-hidden="true"></i>{translate key="plugins.generic.jatsWizard.xmlEditor.insertCreateBtn"}
            </button>
        </div>
    </dialog>

    <!-- Loading overlay -->
    <div class="xe-loading-overlay" id="xe-loading-overlay">
        <div class="xe-spinner"></div>
        <div id="xe-loading-text">{translate key="plugins.generic.jatsWizard.xmlEditor.loading"}</div>
    </div>

    <script>
        window.XML_EDITOR_CONFIG = {
            engineBaseUrl: '{$engineBaseUrl|default:""}'.replace(/&amp;/g, '&'),
            directMode: {if $directMode}true{else}false{/if},
            dataUrl: '{$dataUrl|default:""}'.replace(/&amp;/g, '&'),
            saveUrl: '{$saveUrl|default:""}'.replace(/&amp;/g, '&'),
            imageBaseUrl: '{$imageBaseUrl|default:""}'.replace(/&amp;/g, '&'),
            csrfToken: '{$csrfToken|default:""|escape:"javascript"}',
            returnUrl: '{$returnUrl|default:""}'.replace(/&amp;/g, '&'),
            scieloEnabled: {if $scieloEnabled}true{else}false{/if},
            i18n: {$xmlEditorI18nJson|default:'{}'}
        };
    </script>
    <script src="{$assetsUrl}/js/xml-editor/jats-schema.js?v={$smarty.const.JATSWIZARD_VERSION}"></script>
    <script src="{$assetsUrl}/js/xml-editor/xml-editor.js?v={$smarty.const.JATSWIZARD_VERSION}"></script>
</body>
</html>
