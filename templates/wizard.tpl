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
                <span class="doc-upload-trigger" title="Subir nueva versión DOCX">
                    <input name="file" type="file" aria-label="Subir nueva versión DOCX" />
                    <i class="fa-solid fa-arrow-up-from-bracket" aria-hidden="true"></i>
                </span>
            </form>
            <div class="name">
                <span class="doc-name-text" title="{$markedDataName|escape} v{$markedDataVersion}">{$markedDataName|escape} v{$markedDataVersion}</span><span id="dirty-indicator" title="Cambios pendientes">*</span>
                <a class="doc-download-tag" href="{$engineBaseUrl}&op=download_doc" title="{translate key="plugins.generic.jatsWizard.wizard.downloadDocx"}" aria-label="{translate key="plugins.generic.jatsWizard.wizard.downloadDocx"}">
                    <i class="fa-solid fa-download" aria-hidden="true"></i>
                    <span>.docx</span>
                </a>
            </div>
            <div class="dropdown" id="menu-options">
                <button class="btn bg-transparent border-0 dropdown-toggle no-caret" type="button" id="dropdownMenuButton" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Menú">
                    <i class="fa-solid fa-bars" aria-hidden="true"></i>
                </button>
                <ul class="dropdown-menu dropdown-menu-end" aria-labelledby="dropdownMenuButton">
                    <li><button class="menu-option dropdown-item" id="show-preview"><i class="fa-solid fa-magnifying-glass"></i>{translate key="plugins.generic.jatsWizard.wizard.preview"}</button></li>
                    <li><button class="menu-option dropdown-item" id="show-xml"><i class="fa-solid fa-code"></i>{translate key="plugins.generic.jatsWizard.wizard.viewXml"}</button></li>
                    <li><button class="menu-option dropdown-item" id="edit-xml"><i class="fa-solid fa-pen-to-square"></i>{translate key="plugins.generic.jatsWizard.wizard.editXml"}</button></li>
                    <li><button class="menu-option dropdown-item" id="download-workdir"><i class="fa-solid fa-download"></i>{translate key="plugins.generic.jatsWizard.wizard.downloadWorkdir"}</button></li>
                    <!-- Separador con línea + texto -->
                    <li class="dropdown-divider"></li>
                    <li><button class="menu-option dropdown-item" id="save-marked"><i class="fa-solid fa-cloud-arrow-up"></i>{translate key="plugins.generic.jatsWizard.wizard.saveMarked"}</button></li>
                    <li><button class="menu-option dropdown-item" id="ojs-zip"><i class="fa-solid fa-cloud-arrow-up"></i>{translate key="plugins.generic.jatsWizard.wizard.saveOjs"}</button></li>
                    <li><a href="?op=clean" class="menu-option dropdown-item" id="cancel-wizard"><i class="fa-solid fa-cancel"></i>{translate key="plugins.generic.jatsWizard.wizard.cancel"}</a></li>
                </ul>
            </div>
        </div>
        <div id="xml-patches-invalid-banner" class="alert alert-warning py-2 px-3 mt-2 mb-0 d-none align-items-center justify-content-between flex-wrap gap-2" role="alert">
            <div class="small">
                <i class="fa-solid fa-triangle-exclamation me-1" aria-hidden="true"></i>
                <span id="xml-patches-invalid-text"></span>
            </div>
            <button type="button" class="btn btn-sm btn-warning" id="open-xml-editor-history-btn">
                <i class="fa-solid fa-clock-rotate-left me-1" aria-hidden="true"></i>{translate key="plugins.generic.jatsWizard.wizard.invalidXmlPatchesOpenEditor"}
            </button>
        </div>
        <div class="header-steps" role="navigation" aria-label="{translate key="plugins.generic.jatsWizard.wizard.title"}">
            <div class="header-step" data-index="0">
                <div class="circle">1</div>
                {translate key="plugins.generic.jatsWizard.wizard.stepFront"}
            </div>
            <div class="header-step" data-index="1">
                <div class="circle">2</div>
                {translate key="plugins.generic.jatsWizard.wizard.step0"}
            </div>
            <div class="header-step" data-index="2">
                <div class="circle">3</div>
                {translate key="plugins.generic.jatsWizard.wizard.step1"}
            </div>
            <div class="header-step" data-index="3">
                <div class="circle">4</div>
                {translate key="plugins.generic.jatsWizard.wizard.step2"}
            </div>
            <div class="header-step" data-index="4">
                <div class="circle">5</div>
                {translate key="plugins.generic.jatsWizard.wizard.step3"}
            </div>
            <div class="header-step" data-index="5">
                <div class="circle">6</div>
                {translate key="plugins.generic.jatsWizard.wizard.step4"}
            </div>
        </div>

        <div class="navigation-buttons mb-2">
            <div class="nav-buttons-left">
                <button type="button" class="btn btn-sm btn-secondary prev-step" disabled><i class="fa-solid fa-arrow-left me-1" aria-hidden="true"></i>{translate key="plugins.generic.jatsWizard.wizard.back"}</button>
                <button type="button" class="btn btn-sm btn-primary next-step">{translate key="plugins.generic.jatsWizard.wizard.next"}<i class="fa-solid fa-arrow-right ms-1" aria-hidden="true"></i></button>
                <button type="button" class="btn btn-sm btn-primary finish" id="finish-button" style="display: none;"><i class="fa-solid fa-magnifying-glass me-1" aria-hidden="true"></i>{translate key="plugins.generic.jatsWizard.wizard.preview"}</button>
            </div>
            <div class="nav-buttons-right">
                <label id="highlight-years-container" style="display: none;">
                    <input type="checkbox" class="form-check-input mt-0" id="highlight-years">
                    <span>Resaltar años</span>
                </label>
                <button type="button" class="btn btn-sm btn-primary disabled finish" id="save-button" style="display: block; opacity: 0;"><i class="fa-solid fa-floppy-disk me-1" aria-hidden="true"></i>{translate key="plugins.generic.jatsWizard.wizard.save"}</button>
                <button type="button" class="btn btn-sm btn-primary finish" id="save-ojs" style="display: none;"><i class="fa-solid fa-cloud-arrow-up me-1" aria-hidden="true"></i>{translate key="plugins.generic.jatsWizard.wizard.exportOjs"}</button>
            </div>
        </div>
        <div id="wizard-inner">
            <!-- Paso 1: Portada y metadatos -->
            <div class="step" id="step0">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                    <h5 class="mb-0" id="front-meta-heading" tabindex="-1">{translate key="plugins.generic.jatsWizard.wizard.reviewFrontMeta"}</h5>
                    <div class="d-flex flex-wrap align-items-center gap-2">
                        <button type="button" class="btn btn-sm btn-outline-secondary" id="reload-front-meta-ojs-btn">
                            <i class="fa-solid fa-arrows-rotate"></i> {translate key="plugins.generic.jatsWizard.wizard.reloadFrontOjs"}
                        </button>
                        <button type="button" class="btn btn-sm btn-outline-primary" id="sync-front-meta-ojs-btn">
                            <i class="fa-solid fa-rotate"></i> {translate key="plugins.generic.jatsWizard.wizard.syncOjs"}
                        </button>
                    </div>
                </div>
                <p class="text-muted small mb-3">{translate key="plugins.generic.jatsWizard.wizard.frontMetaDesc"}</p>

                <div id="front-meta-feedback" class="alert py-2 px-3 small" style="display:none;" role="status" aria-live="polite"></div>

                <form id="front-meta-form" aria-labelledby="front-meta-heading" novalidate>
                    <!-- Sección 1: Idioma e identificación -->
                    <fieldset class="fm-section">
                        <legend class="fm-section-legend">
                            <span><i class="fa-solid fa-id-card me-1"></i>{translate key="plugins.generic.jatsWizard.wizard.fmSectionIdentification"}</span>
                            <span class="fm-xml-only-badge" title="{translate key="plugins.generic.jatsWizard.wizard.fmXmlOnlyTooltip"}"><i class="fa-solid fa-file-code" aria-hidden="true"></i> {translate key="plugins.generic.jatsWizard.wizard.fmXmlOnlyBadge"}</span>
                        </legend>
                        <p class="fm-xml-only-note">{translate key="plugins.generic.jatsWizard.wizard.fmXmlOnlySectionNote"}</p>
                        <div class="row g-3">
                            {if $supportedLocales|@count > 0}
                            <div class="col-md-4">
                                <label class="form-label small fw-semibold mb-1" for="article-locale-select">
                                    <i class="fa-solid fa-language me-1"></i>{translate key="plugins.generic.jatsWizard.wizard.articleLocale"}
                                </label>
                                <select class="form-select form-select-sm" id="article-locale-select" name="articleLocale">
                                    {foreach from=$supportedLocales key=locCode item=locName}
                                        <option value="{$locCode|escape}" {if $locCode == $articleLocale}selected{/if}>{$locName|escape}</option>
                                    {/foreach}
                                </select>
                            </div>
                            {/if}
                            <div class="col-md-4">
                                <label class="form-label small fw-semibold mb-1" for="fm-articleType">
                                    {translate key="plugins.generic.jatsWizard.wizard.fmArticleType"}
                                </label>
                                <select class="form-select form-select-sm fm-scalar-input" id="fm-articleType" name="articleType" data-fm-scalar="articleType">
                                    <option value="research-article">research-article</option>
                                    <option value="review-article">review-article</option>
                                    <option value="editorial">editorial</option>
                                    <option value="case-report">case-report</option>
                                    <option value="book-review">book-review</option>
                                    <option value="brief-report">brief-report</option>
                                    <option value="letter">letter</option>
                                    <option value="correction">correction</option>
                                    <option value="retraction">retraction</option>
                                    <option value="other">other</option>
                                </select>
                            </div>
                            <div class="col-md-4">
                                <label class="form-label small fw-semibold mb-1" for="fm-doi">
                                    {translate key="plugins.generic.jatsWizard.wizard.fmDoi"}
                                </label>
                                <input type="text" class="form-control form-control-sm fm-scalar-input fm-readonly-ojs" id="fm-doi" name="doi" data-fm-scalar="doi" placeholder="—" readonly>
                            </div>
                            <div class="col-12">
                                <div class="fm-ml-field" data-fm-ml="subject" data-fm-type="text" data-fm-label="{translate key="plugins.generic.jatsWizard.wizard.fmSubject"}"></div>
                            </div>
                        </div>
                    </fieldset>

                    <!-- Sección 2: Títulos, resumen y palabras clave -->
                    <fieldset class="fm-section">
                        <legend class="fm-section-legend">
                            <i class="fa-solid fa-file-lines me-1"></i>{translate key="plugins.generic.jatsWizard.wizard.fmSectionContent"}
                        </legend>
                        <div class="row g-3">
                            <div class="col-12">
                                <div class="fm-ml-field" data-fm-ml="title" data-fm-type="text" data-fm-label="{translate key="plugins.generic.jatsWizard.wizard.fmTitle"}"></div>
                            </div>
                            <div class="col-12">
                                <div class="fm-ml-field" data-fm-ml="subtitle" data-fm-type="text" data-fm-label="{translate key="plugins.generic.jatsWizard.wizard.fmSubtitle"}"></div>
                            </div>
                            <div class="col-12">
                                <div class="fm-ml-field" data-fm-ml="abstract" data-fm-type="richtext" data-fm-label="{translate key="plugins.generic.jatsWizard.wizard.fmAbstract"}"></div>
                            </div>
                            <div class="col-12">
                                <div class="fm-ml-field" data-fm-ml="keywords" data-fm-type="keywords" data-fm-label="{translate key="plugins.generic.jatsWizard.wizard.fmKeywords"}"></div>
                            </div>
                        </div>
                    </fieldset>

                    <!-- Sección 3: Publicación, número, paginación y portada -->
                    <fieldset class="fm-section">
                        <legend class="fm-section-legend">
                            <i class="fa-solid fa-book-open me-1"></i>{translate key="plugins.generic.jatsWizard.wizard.fmSectionPublication"}
                        </legend>
                        <div class="row g-3">
                            <div class="col-md-3">
                                <label class="form-label small fw-semibold mb-1" for="fm-datePublished">
                                    {translate key="plugins.generic.jatsWizard.wizard.fmDatePublished"}
                                </label>
                                <input type="date" class="form-control form-control-sm fm-scalar-input" id="fm-datePublished" name="datePublished" data-fm-scalar="datePublished">
                            </div>
                            <div class="col-md-3">
                                <label class="form-label small fw-semibold mb-1" for="fm-issueYear">
                                    {translate key="plugins.generic.jatsWizard.wizard.fmIssueYear"}
                                </label>
                                <input type="text" class="form-control form-control-sm fm-scalar-input fm-readonly-ojs" id="fm-issueYear" name="issueYear" data-fm-scalar="issueYear" placeholder="—" readonly>
                            </div>
                            <div class="col-md-3">
                                <label class="form-label small fw-semibold mb-1" for="fm-volume">
                                    {translate key="plugins.generic.jatsWizard.wizard.fmVolume"}
                                </label>
                                <input type="text" class="form-control form-control-sm fm-scalar-input fm-readonly-ojs" id="fm-volume" name="volume" data-fm-scalar="volume" placeholder="—" readonly>
                            </div>
                            <div class="col-md-3">
                                <label class="form-label small fw-semibold mb-1" for="fm-issue">
                                    {translate key="plugins.generic.jatsWizard.wizard.fmIssue"}
                                </label>
                                <input type="text" class="form-control form-control-sm fm-scalar-input fm-readonly-ojs" id="fm-issue" name="issue" data-fm-scalar="issue" placeholder="—" readonly>
                            </div>
                            <div class="col-md-3">
                                <label class="form-label small fw-semibold mb-1" for="fm-elocationId">
                                    {translate key="plugins.generic.jatsWizard.publication.elocationId"}
                                </label>
                                <input type="text" class="form-control form-control-sm fm-scalar-input" id="fm-elocationId" name="elocationId" data-fm-scalar="elocationId" placeholder="e01" autocorrect="off" autocapitalize="none" spellcheck="false">
                            </div>
                            <div class="col-md-3">
                                <label class="form-label small fw-semibold mb-1" for="fm-fpage">
                                    {translate key="plugins.generic.jatsWizard.createGalley.fpage"}
                                </label>
                                <input type="text" class="form-control form-control-sm fm-scalar-input" id="fm-fpage" name="fpage" data-fm-scalar="fpage">
                            </div>
                            <div class="col-md-3">
                                <label class="form-label small fw-semibold mb-1" for="fm-lpage">
                                    {translate key="plugins.generic.jatsWizard.createGalley.lpage"}
                                </label>
                                <input type="text" class="form-control form-control-sm fm-scalar-input" id="fm-lpage" name="lpage" data-fm-scalar="lpage">
                            </div>
                            <div class="col-md-3">
                                <label class="form-label small fw-semibold mb-1" for="fm-pageCount">
                                    {translate key="plugins.generic.jatsWizard.wizard.fmPageCount"}
                                </label>
                                <input type="text" inputmode="numeric" class="form-control form-control-sm fm-scalar-input" id="fm-pageCount" name="pageCount" data-fm-scalar="pageCount">
                            </div>
                            <div class="col-12">
                                <label class="form-label small fw-semibold mb-1 d-flex align-items-center flex-wrap gap-1" for="fm-issueCoverUrl">
                                    <span>{translate key="plugins.generic.jatsWizard.wizard.fmIssueCoverUrl"}</span>
                                    <span class="fm-xml-only-badge" title="{translate key="plugins.generic.jatsWizard.wizard.fmXmlOnlyTooltip"}"><i class="fa-solid fa-file-code" aria-hidden="true"></i> {translate key="plugins.generic.jatsWizard.wizard.fmXmlOnlyBadge"}</span>
                                </label>
                                <div class="d-flex align-items-center gap-2">
                                    <input type="url" class="form-control form-control-sm fm-scalar-input" id="fm-issueCoverUrl" name="issueCoverUrl" data-fm-scalar="issueCoverUrl" placeholder="https://..." autocorrect="off" autocapitalize="none" spellcheck="false">
                                    <div id="fm-issueCoverPreview" class="fm-cover-preview" style="display:none;"></div>
                                </div>
                            </div>
                        </div>
                    </fieldset>

                    <!-- Sección 4: Historial editorial -->
                    <fieldset class="fm-section">
                        <legend class="fm-section-legend">
                            <span><i class="fa-solid fa-clock-rotate-left me-1"></i>{translate key="plugins.generic.jatsWizard.wizard.fmSectionHistory"}</span>
                            <span class="fm-xml-only-badge" title="{translate key="plugins.generic.jatsWizard.wizard.fmXmlOnlyTooltip"}"><i class="fa-solid fa-file-code" aria-hidden="true"></i> {translate key="plugins.generic.jatsWizard.wizard.fmXmlOnlyBadge"}</span>
                        </legend>
                        <p class="fm-xml-only-note">{translate key="plugins.generic.jatsWizard.wizard.fmXmlOnlySectionNote"}</p>
                        <div class="row g-3">
                            <div class="col-md-4">
                                <label class="form-label small fw-semibold mb-1" for="fm-dateReceived">
                                    {translate key="plugins.generic.jatsWizard.wizard.fmDateReceived"}
                                </label>
                                <input type="date" class="form-control form-control-sm fm-scalar-input" id="fm-dateReceived" name="dateReceived" data-fm-scalar="dateReceived">
                            </div>
                            <div class="col-md-4">
                                <label class="form-label small fw-semibold mb-1" for="fm-dateRevised">
                                    {translate key="plugins.generic.jatsWizard.wizard.fmDateRevised"}
                                </label>
                                <input type="date" class="form-control form-control-sm fm-scalar-input" id="fm-dateRevised" name="dateRevised" data-fm-scalar="dateRevised">
                            </div>
                            <div class="col-md-4">
                                <label class="form-label small fw-semibold mb-1" for="fm-dateAccepted">
                                    {translate key="plugins.generic.jatsWizard.wizard.fmDateAccepted"}
                                </label>
                                <input type="date" class="form-control form-control-sm fm-scalar-input" id="fm-dateAccepted" name="dateAccepted" data-fm-scalar="dateAccepted">
                            </div>
                        </div>
                    </fieldset>

                    <!-- Sección 5: Licencia y permisos -->
                    <fieldset class="fm-section">
                        <legend class="fm-section-legend">
                            <i class="fa-solid fa-scale-balanced me-1"></i>{translate key="plugins.generic.jatsWizard.wizard.fmSectionPermissions"}
                        </legend>
                        <div class="row g-3">
                            <div class="col-12">
                                <label class="form-label small fw-semibold mb-1" for="fm-licenseUrl">
                                    {translate key="plugins.generic.jatsWizard.wizard.fmLicenseUrl"}
                                </label>
                                <input type="url" class="form-control form-control-sm fm-scalar-input" id="fm-licenseUrl" name="licenseUrl" data-fm-scalar="licenseUrl" placeholder="https://creativecommons.org/licenses/by/4.0/" autocorrect="off" autocapitalize="none" spellcheck="false">
                            </div>
                            <div class="col-12">
                                <div class="fm-ml-field" data-fm-ml="licenseText" data-fm-type="textarea" data-fm-rows="2" data-fm-xml-only="1" data-fm-label="{translate key="plugins.generic.jatsWizard.wizard.fmLicenseText"}"></div>
                            </div>
                        </div>
                    </fieldset>

                    <!-- Sección 6: Datos de la revista -->
                    <fieldset class="fm-section">
                        <legend class="fm-section-legend">
                            <span><i class="fa-solid fa-building-columns me-1"></i>{translate key="plugins.generic.jatsWizard.wizard.fmSectionJournal"}</span>
                            <span class="fm-xml-only-badge" title="{translate key="plugins.generic.jatsWizard.wizard.fmXmlOnlyTooltip"}"><i class="fa-solid fa-file-code" aria-hidden="true"></i> {translate key="plugins.generic.jatsWizard.wizard.fmXmlOnlyBadge"}</span>
                        </legend>
                        <p class="fm-xml-only-note">{translate key="plugins.generic.jatsWizard.wizard.fmXmlOnlySectionNote"}</p>
                        <div class="row g-3">
                            <div class="col-md-6">
                                <div class="fm-ml-field" data-fm-ml="journalTitle" data-fm-type="text" data-fm-label="{translate key="plugins.generic.jatsWizard.wizard.fmJournalTitle"}"></div>
                            </div>
                            <div class="col-md-6">
                                <div class="fm-ml-field" data-fm-ml="journalAbbreviation" data-fm-type="text" data-fm-label="{translate key="plugins.generic.jatsWizard.wizard.fmJournalAbbreviation"}"></div>
                            </div>
                            <div class="col-md-3">
                                <label class="form-label small fw-semibold mb-1" for="fm-journalId">
                                    {translate key="plugins.generic.jatsWizard.wizard.fmJournalId"}
                                </label>
                                <input type="text" class="form-control form-control-sm fm-scalar-input" id="fm-journalId" name="journalId" data-fm-scalar="journalId" autocorrect="off" autocapitalize="none" spellcheck="false">
                            </div>
                            <div class="col-md-3">
                                <label class="form-label small fw-semibold mb-1" for="fm-printIssn">
                                    {translate key="plugins.generic.jatsWizard.wizard.fmPrintIssn"}
                                </label>
                                <input type="text" class="form-control form-control-sm fm-scalar-input" id="fm-printIssn" name="printIssn" data-fm-scalar="printIssn" autocorrect="off" spellcheck="false">
                            </div>
                            <div class="col-md-3">
                                <label class="form-label small fw-semibold mb-1" for="fm-onlineIssn">
                                    {translate key="plugins.generic.jatsWizard.wizard.fmOnlineIssn"}
                                </label>
                                <input type="text" class="form-control form-control-sm fm-scalar-input" id="fm-onlineIssn" name="onlineIssn" data-fm-scalar="onlineIssn" autocorrect="off" spellcheck="false">
                            </div>
                            <div class="col-md-3">
                                <label class="form-label small fw-semibold mb-1" for="fm-publisherName">
                                    {translate key="plugins.generic.jatsWizard.wizard.fmPublisherName"}
                                </label>
                                <input type="text" class="form-control form-control-sm fm-scalar-input" id="fm-publisherName" name="publisherName" data-fm-scalar="publisherName">
                            </div>
                        </div>
                    </fieldset>
                </form>
            </div>

            <!-- Paso 2: Autores y filiaciones -->
            <div class="step" id="step1">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                    <h5 class="mb-0">{translate key="plugins.generic.jatsWizard.wizard.reviewAffiliations"}</h5>
                    <div class="d-flex flex-wrap align-items-center gap-2">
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

            <!-- Paso 3: Revisar tabla de contenidos -->
            <div class="step" id="step2">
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

            <!-- Paso 4: Validación de imágenes y tablas -->
            <div class="step" id="step3">
                <h5>{translate key="plugins.generic.jatsWizard.wizard.reviewFigures"}</h5>
                <h6 class="mb-2" id="figures-counter-heading">Se han detectado 4 imágenes</h6>
                <p>
                    {translate key="plugins.generic.jatsWizard.wizard.figuresDesc"} <a href="{$assetsUrl}/doc/#figures-review" target="_blank">{translate key="plugins.generic.jatsWizard.wizard.figuresLink"}</a>
                </p>
                <div id="imageCarousel">
                </div>

            </div>

            <!-- Paso 5: Revisión de referencias -->
            <div class="step" id="step4">
                <div class="step-header-bar">
                    <h5 class="mb-0">{translate key="plugins.generic.jatsWizard.wizard.reviewRefs"}</h5>
                    <a href="#" class="btn btn-sm btn-outline-secondary" id="regenerate-references">
                        <i class="fa-solid fa-arrows-rotate me-1" aria-hidden="true"></i>{translate key="plugins.generic.jatsWizard.wizard.regenOjs"}
                    </a>
                </div>
                
                <div id="referenceCards">
                    <!-- Las tarjetas se generarán dinámicamente con JavaScript -->
                </div>
            </div>

            <!-- Paso 6: Revisión de citaciones -->
            <div class="step" id="step5">
                <div class="step-header-bar">
                    <h5 class="mb-0">{translate key="plugins.generic.jatsWizard.wizard.reviewCitations"}</h5>
                </div>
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

    <!-- Modal a pantalla completa para el Editor Visual XML -->
    <dialog id="xml-editor-dialog" class="xml-editor-fullscreen-dialog" closedby="none" aria-label="{translate key="plugins.generic.jatsWizard.xmlEditor.title"}">
        <iframe id="xml-editor-iframe" class="xml-editor-iframe" src="about:blank" title="{translate key="plugins.generic.jatsWizard.xmlEditor.title"}"></iframe>
    </dialog>

    <script src="https://code.jquery.com/jquery-3.6.0.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>

    <script>
        window.WIZARD_I18N = {$wizardI18nJson|default:'{}'};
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
                alert(window.WIZARD_I18N.errorLoading || 'Error loading documents');
                return;
            }            
            window.wizard = wizard;
        });
    </script>

</body>

</html>
