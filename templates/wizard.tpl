<!DOCTYPE html>
<html lang="es">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{translate key="plugins.generic.jatsWizard.wizard.title"}</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css" crossorigin="anonymous" referrerpolicy="no-referrer" />
    <link href="{$assetsUrl}/css/wizard.css?v={$smarty.const.JATSWIZARD_VERSION}" rel="stylesheet">
</head>

<body>

    <div id="wizard" class="container">
        {if $errorMsg}
            <div class="alert alert-danger mt-3" role="alert">
                <strong>{translate key="plugins.generic.jatsWizard.start.conversionError"}</strong> <br/>
                <p>{translate key="plugins.generic.jatsWizard.start.conversionErrorDesc"}</p>
                <button class="btn btn-sm btn-outline-danger mt-2" type="button" data-bs-toggle="collapse" data-bs-target="#errorDetailsWizard" aria-expanded="false" aria-controls="errorDetailsWizard">
                    {translate key="plugins.generic.jatsWizard.start.moreDetails"}
                </button>
                <div class="collapse mt-3" id="errorDetailsWizard">
                    <div class="card card-body bg-light text-danger" style="font-family: monospace; white-space: pre-wrap; font-size: 0.85em;">
                        {$errorMsg|escape}
                    </div>
                </div>
            </div>
        {/if}
        <div class="doc-title">
            <form id="update-doc-form" method="post" action="{$engineBaseUrl}&op=upload_doc" enctype="multipart/form-data">
                <span style="position:relative;top: 4px;min-width: 30px;display: inline-block;text-align: center;cursor:pointer"><input name="file" type="file" style="width:40px;position:absolute;height:25px;opacity:0" /><i class="fa-solid fa-arrow-up-from-bracket"></i></span>
            </form>
            <div class="name"><a href="{$engineBaseUrl}&op=download_doc" style="color:white">{$markedDataName} v{$markedDataVersion}</a><span id="dirty-indicator" style="color:red">*</span></div>
            <div class="dropdown" id="menu-options">
                <button class="btn bg-transparent border-0 dropdown-toggle no-caret" type="button" id="dropdownMenuButton" data-bs-toggle="dropdown" aria-expanded="false">
                    &#9776;
                </button>
                <ul class="dropdown-menu" aria-labelledby="dropdownMenuButton">
                    <li><button class="menu-option dropdown-item" id="show-preview"><i class="fa-solid fa-magnifying-glass"></i>{translate key="plugins.generic.jatsWizard.wizard.preview"}</button></li>
                    <li><button class="menu-option dropdown-item" id="show-xml"><i class="fa-solid fa-code"></i>{translate key="plugins.generic.jatsWizard.wizard.viewXml"}</button></li>
                    <li><button class="menu-option dropdown-item" id="download-workdir"><i class="fa-solid fa-download"></i>{translate key="plugins.generic.jatsWizard.wizard.downloadWorkdir"}</button></li>
                    <!-- Separador con línea + texto -->
                    <li class="dropdown-divider"></li>
                    <li><button class="menu-option dropdown-item" id="save-marked"><i class="fa-solid fa-cloud-arrow-up"></i>{translate key="plugins.generic.jatsWizard.wizard.saveMarked"}</button></li>
                    <li><button class="menu-option dropdown-item" id="ojs-zip"><i class="fa-solid fa-cloud-arrow-up"></i>{translate key="plugins.generic.jatsWizard.wizard.saveOjs"}</button></li>
                    <li><a href="?op=clean" class="menu-option dropdown-item" id="cancel-wizard"><i class="fa-solid fa-cancel"></i>{translate key="plugins.generic.jatsWizard.wizard.cancel"}</a></li>
                </ul>
            </div>
        </div>
        <div class="header-steps">
            <div class="header-step" data-index="0">
                <div class="circle">1</div>
                {translate key="plugins.generic.jatsWizard.wizard.step0"}
            </div>
            <div class="header-step" data-index="1">
                <div class="circle">2</div>
                {translate key="plugins.generic.jatsWizard.wizard.step1"}
            </div>
            <div class="header-step" data-index="2">
                <div class="circle">3</div>
                {translate key="plugins.generic.jatsWizard.wizard.step2"}
            </div>
            <div class="header-step" data-index="3">
                <div class="circle">4</div>
                {translate key="plugins.generic.jatsWizard.wizard.step3"}
            </div>
            <div class="header-step" data-index="4">
                <div class="circle">5</div>
                {translate key="plugins.generic.jatsWizard.wizard.step4"}
            </div>
        </div>

        <div class="navigation-buttons mb-2">
            <button type="button" class="btn btn-sm btn-secondary prev-step" disabled>{translate key="plugins.generic.jatsWizard.wizard.back"}</button>
            <button type="button" class="btn btn-sm btn-primary next-step">{translate key="plugins.generic.jatsWizard.wizard.next"}</button>
            <button type="button" class="btn btn-sm btn-primary finish" id="finish-button" style="display: none;"><i class="fa-solid fa-magnifying-glass"></i> {translate key="plugins.generic.jatsWizard.wizard.preview"}</button>
            <label id="highlight-years-container" style="float: right; margin-left: 15px; margin-top: 5px; display: none;">
                <input type="checkbox" id="highlight-years"> Resaltar años
            </label>
            <button type="button" class="btn btn-sm btn-primary disabled finish" id="save-button" style="float:right;display: block;opacity:0"><i class="fa-solid fa-save"></i> {translate key="plugins.generic.jatsWizard.wizard.save"}</button>
            <button type="button" class="float-right btn btn-sm btn-primary finish" id="save-ojs" style="float:right;display: none;"><i class="fa-solid fa-cloud-arrow-up"></i> {translate key="plugins.generic.jatsWizard.wizard.exportOjs"}</button>
        </div>
        <div id="wizard-inner">
            <!-- Paso 1: Autores y filiaciones -->
            <div class="step" id="step0">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                    <h5 class="mb-0">{translate key="plugins.generic.jatsWizard.wizard.reviewAffiliations"}</h5>
                    <div class="d-flex flex-wrap gap-2">
                        <button type="button" class="btn btn-sm btn-outline-secondary" id="split-affiliations-btn" style="display:none;">
                            <i class="fa-solid fa-scissors"></i> {translate key="plugins.generic.jatsWizard.wizard.splitSemicolon"}
                        </button>
                        <button type="button" class="btn btn-sm btn-outline-primary" id="sync-affiliations-ojs-btn">
                            <i class="fa-solid fa-rotate"></i> {translate key="plugins.generic.jatsWizard.wizard.syncOjs"}
                        </button>
                    </div>
                </div>
                <p class="text-muted small mb-3">{translate key="plugins.generic.jatsWizard.wizard.affiliationsDesc"}</p>

                <div id="affiliations-feedback" class="alert py-2 px-3 small" style="display:none;" role="alert"></div>

                <!-- Vista previa en vivo -->
                <div class="card mb-3 aff-preview-card">
                    <div class="card-header py-1 px-2 small fw-semibold bg-light">
                        <i class="fa-solid fa-eye me-1"></i> {translate key="plugins.generic.jatsWizard.wizard.affiliationsPreview"}
                    </div>
                    <div class="card-body py-2 px-3" id="affiliationsLivePreview"></div>
                </div>

                <!-- Catálogo de filiaciones -->
                <div class="d-flex justify-content-between align-items-center mb-2">
                    <h6 class="mb-0 fw-semibold">{translate key="plugins.generic.jatsWizard.wizard.affiliationsCatalog"}</h6>
                    <button type="button" class="btn btn-sm btn-primary" id="add-affiliation-btn">
                        <i class="fa-solid fa-plus"></i> {translate key="plugins.generic.jatsWizard.wizard.addAffiliation"}
                    </button>
                </div>
                <div id="affiliationsCatalog" class="mb-4"></div>

                <!-- Matriz autores <-> filiaciones y correspondencia -->
                <h6 class="mb-2 fw-semibold">{translate key="plugins.generic.jatsWizard.wizard.authorsMatrix"}</h6>
                <div id="authorsAffiliationsList"></div>
            </div>

            <!-- Paso 2: Revisar tabla de contenidos -->
            <div class="step" id="step1">
                <h5>{translate key="plugins.generic.jatsWizard.wizard.reviewToc"}</h5>
                <p>{translate key="plugins.generic.jatsWizard.wizard.tocDesc"} <a href="{$assetsUrl}/doc/#table-contents-review" target="_blank">{translate key="plugins.generic.jatsWizard.wizard.tocLink"}</a></p>
                <div id="tableOfContents">
                </div>
                <div class="auto-select-disclaimer" style="display:none">
                    <p> {translate key="plugins.generic.jatsWizard.wizard.tocWarning1"}</p>
                    <p> {translate key="plugins.generic.jatsWizard.wizard.tocWarning2"}</p>
                </div>
                <div id="warning-toc" style="float: right;display:none">
                    <div id="warning-toc-text" class="text-danger">2 secciones ocultas</div>
                    <div>
                        <button style="float:right" class="btn btn-sm btn-secondary" id="recover-index">{translate key="plugins.generic.jatsWizard.wizard.restoreIndex"}</button>
                    </div>
                </div>
            </div>

            <!-- Paso 3: Validación de imágenes y tablas -->
            <div class="step" id="step2">
                <h5>{translate key="plugins.generic.jatsWizard.wizard.reviewFigures"}</h5>
                <h6 class="mb-2" id="figures-counter-heading">Se han detectado 4 imágenes</h6>
                <p>
                    {translate key="plugins.generic.jatsWizard.wizard.figuresDesc"} <a href="{$assetsUrl}/doc/#figures-review" target="_blank">{translate key="plugins.generic.jatsWizard.wizard.figuresLink"}</a>
                </p>
                <div id="imageCarousel">
                </div>

            </div>

            <!-- Paso 4: Revisión de referencias -->
            <div class="step" id="step3">
                <h5 style="margin-bottom:15px">{translate key="plugins.generic.jatsWizard.wizard.reviewRefs"}
                    <a href="#" style="float:right" class="btn btn-sm btn-secondary" id="regenerate-references">{translate key="plugins.generic.jatsWizard.wizard.regenOjs"}</a>
                </h5>
                <!-- enlace tipo button right para regenerar referencias -->
                
                <div id="referenceCards">
                    <!-- Las tarjetas se generarán dinámicamente con JavaScript -->
                </div>
            </div>

            <!-- Paso 5: Revisión de citaciones -->
            <div class="step" id="step4">
                <h5>{translate key="plugins.generic.jatsWizard.wizard.reviewCitations"}</h5>
                <div id="articleText">
                    <!-- El texto del artículo se generará dinámicamente con JavaScript -->
                </div>
            </div>
        </div>
    </div>

    <!-- Modal para selección de citas -->
    <div class="modal fade" id="citationModal" tabindex="-1" aria-labelledby="citationModalLabel" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered modal-custom-height">
            <div class="modal-content" id="citationModalContent">
                <div class="modal-header" id="citationModalHeader" style="cursor: move;">
                    <h5 class="modal-title" id="citationModalLabel">{translate key="plugins.generic.jatsWizard.wizard.selectRef"}</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    <input type="text" id="referenceSearch" class="form-control mb-3" placeholder="Buscar referencias...">
                    <div id="citationBlocks">
                        <!-- Los bloques de citación se generarán dinámicamente con JavaScript -->
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-sm btn-secondary" data-bs-dismiss="modal">{translate key="plugins.generic.jatsWizard.wizard.cancelModal"}</button>
                    <button type="button" class="btn btn-sm btn-primary" id="acceptCitation" data-bs-dismiss="modal">{translate key="plugins.generic.jatsWizard.wizard.accept"}</button>
                </div>
            </div>
        </div>
    </div>

    <script src="https://code.jquery.com/jquery-3.6.0.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>

    <script>
        window.WIZARD_I18N = {
            confirmUnvalidated: '{translate key="plugins.generic.jatsWizard.wizard.confirmUnvalidated" escape="javascript"}',
            confirmCancel: '{translate key="plugins.generic.jatsWizard.wizard.confirmCancel" escape="javascript"}',
            noFieldsToAdd: '{translate key="plugins.generic.jatsWizard.wizard.noFieldsToAdd" escape="javascript"}',
            figureNoTitle: '{translate key="plugins.generic.jatsWizard.wizard.figureNoTitle" escape="javascript"}',
            noTitleSuffix: '{translate key="plugins.generic.jatsWizard.wizard.noTitleSuffix" escape="javascript"}',
            untitled: '{translate key="plugins.generic.jatsWizard.wizard.untitled" escape="javascript"}',
            deleteRef: '{translate key="plugins.generic.jatsWizard.wizard.deleteRef" escape="javascript"}',
            newAuthorAdded: '{translate key="plugins.generic.jatsWizard.wizard.newAuthorAdded" escape="javascript"}',
            insertAfter: '{translate key="plugins.generic.jatsWizard.wizard.insertAfter" escape="javascript"}',
            insertBefore: '{translate key="plugins.generic.jatsWizard.wizard.insertBefore" escape="javascript"}',
            deleteReference: '{translate key="plugins.generic.jatsWizard.wizard.deleteReference" escape="javascript"}',
            addAuthor: '{translate key="plugins.generic.jatsWizard.wizard.addAuthor" escape="javascript"}',
            addField: '{translate key="plugins.generic.jatsWizard.wizard.addField" escape="javascript"}',
            copyToClipboard: '{translate key="plugins.generic.jatsWizard.wizard.copyToClipboard" escape="javascript"}',
            copied: '{translate key="plugins.generic.jatsWizard.wizard.copied" escape="javascript"}',
            saveSuccess: '{translate key="plugins.generic.jatsWizard.wizard.saveSuccess" escape="javascript"}',
            syncOjsConfirm: '{translate key="plugins.generic.jatsWizard.wizard.syncOjsConfirm" escape="javascript"}',
            syncOjsSuccess: '{translate key="plugins.generic.jatsWizard.wizard.syncOjsSuccess" escape="javascript"}',
            affSaveSuccess: '{translate key="plugins.generic.jatsWizard.wizard.affSaveSuccess" escape="javascript"}',
            affSaveError: '{translate key="plugins.generic.jatsWizard.wizard.affSaveError" escape="javascript"}',
            affOriginalLabel: '{translate key="plugins.generic.jatsWizard.wizard.affOriginalLabel" escape="javascript"}',
            affOriginalPlaceholder: '{translate key="plugins.generic.jatsWizard.wizard.affOriginalPlaceholder" escape="javascript"}',
            affCountryLabel: '{translate key="plugins.generic.jatsWizard.wizard.affCountryLabel" escape="javascript"}',
            affCountryNone: '{translate key="plugins.generic.jatsWizard.wizard.affCountryNone" escape="javascript"}',
            affScieloToggle: '{translate key="plugins.generic.jatsWizard.wizard.affScieloToggle" escape="javascript"}',
            affOrgname: '{translate key="plugins.generic.jatsWizard.wizard.affOrgname" escape="javascript"}',
            affOrgdiv1: '{translate key="plugins.generic.jatsWizard.wizard.affOrgdiv1" escape="javascript"}',
            affOrgdiv2: '{translate key="plugins.generic.jatsWizard.wizard.affOrgdiv2" escape="javascript"}',
            affCity: '{translate key="plugins.generic.jatsWizard.wizard.affCity" escape="javascript"}',
            affState: '{translate key="plugins.generic.jatsWizard.wizard.affState" escape="javascript"}',
            affComposeOriginal: '{translate key="plugins.generic.jatsWizard.wizard.affComposeOriginal" escape="javascript"}',
            affUnassigned: '{translate key="plugins.generic.jatsWizard.wizard.affUnassigned" escape="javascript"}',
            affAuthorsCount: '{translate key="plugins.generic.jatsWizard.wizard.affAuthorsCount" escape="javascript"}',
            affNoAffiliations: '{translate key="plugins.generic.jatsWizard.wizard.affNoAffiliations" escape="javascript"}',
            affNoAuthors: '{translate key="plugins.generic.jatsWizard.wizard.affNoAuthors" escape="javascript"}',
            affCorresponding: '{translate key="plugins.generic.jatsWizard.wizard.affCorresponding" escape="javascript"}',
            affPrimaryOjs: '{translate key="plugins.generic.jatsWizard.wizard.affPrimaryOjs" escape="javascript"}',
            affCorrespNotePlaceholder: '{translate key="plugins.generic.jatsWizard.wizard.affCorrespNotePlaceholder" escape="javascript"}',
            affMoveUp: '{translate key="plugins.generic.jatsWizard.wizard.affMoveUp" escape="javascript"}',
            affMoveDown: '{translate key="plugins.generic.jatsWizard.wizard.affMoveDown" escape="javascript"}',
            affDelete: '{translate key="plugins.generic.jatsWizard.wizard.affDelete" escape="javascript"}',
            affDeleteConfirm: '{translate key="plugins.generic.jatsWizard.wizard.affDeleteConfirm" escape="javascript"}',
            affOjsOriginalHint: '{translate key="plugins.generic.jatsWizard.wizard.affOjsOriginalHint" escape="javascript"}'
        };
    </script>
    <script src="{$assetsUrl}/js/wizard.js?v={$smarty.const.JATSWIZARD_VERSION}"></script>
    <script>
        $(document).ready(async function() {
            const JATSWIZARD_ENGINE_URL = '{$engineBaseUrl}'.replace(/&amp;/g, '&');
            const wizard = new Wizard('#wizard', JATSWIZARD_ENGINE_URL);
            try {
                await wizard.loadDocuments();
            } catch (error) {
                console.error("Error loading documents:", error);
                alert('{translate key="plugins.generic.jatsWizard.wizard.errorLoading" escape="javascript"}');
                return;
            }            
            window.wizard = wizard;
        });
    </script>

</body>

</html>
