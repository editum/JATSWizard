
function showLoadingMask(text) {
    // Verifica que no exista ya la máscara
    if (document.getElementById('loading-mask')) {
        return; // Ya está mostrando
    }

    const mask = document.createElement('div');
    mask.id = 'loading-mask';
    mask.className = 'loading-mask';

    const spinner = document.createElement('div');
    spinner.className = 'loading-spinner';

    const title = document.createElement('div');
    title.className = 'loading-title';
    title.textContent = text || 'Cargando...';

    mask.appendChild(spinner);
    mask.appendChild(title);

    document.body.appendChild(mask);
}

function hideLoadingMask() {
    const mask = document.getElementById('loading-mask');
    if (mask) {
        mask.remove();
    }
}
class Wizard {
    constructor(selector, JATSWIZARD_ENGINE_URL) {
        this.wizard = document.querySelector(selector);
        this.steps = this.wizard.querySelectorAll('.header-step');
        // init currentStep from hash #Number
        const hash = window.location.hash;
        let stepNumber = hash ? parseInt(hash.replace('#', '')) : 0;

        if (isNaN(stepNumber) || stepNumber < 0 || stepNumber >= this.steps.length) {
            stepNumber = 0;
        }
        this.currentStep = stepNumber;
        this.imagePath = JATSWIZARD_ENGINE_URL + '&op=img&img=';
        this.engineUrl = JATSWIZARD_ENGINE_URL;
        this._updateSteps();
        this.selectedSections = '';
        this.dirty = false;
        this.frontMetaDirty = false;
        this.frontMetaState = null;
        this.frontMetaSupportedLocales = {};
        this.frontMetaArticleLocale = '';
        this.frontMetaFieldLocales = {};
        this.affiliationsDirty = false;
        this.affiliationsState = null;
        this.affiliationsAuthors = [];
        this.affiliationsCountries = {};
        this.scieloEnabled = false;
        this._affExpandedScielo = {};
        this._affNextTempId = 1;
        this.xmlPatches = [];
        this._xmlEditorDirty = false;
        this.setDirty(false);
        this.init();
    }
    error(msg) {
        console.log(msg);
        alert(msg);
    }
    async close() {
        window.location.href = this.engineUrl + "&op=clean";
    }
    _getSelectedSections() {
        let map = {};
        this.wizard.querySelectorAll('#tableOfContents .selected').forEach(section => {
            const id = section.dataset.secId || section.id.replace('h-', '');
            const span = section.querySelector('span[contenteditable="true"]');
            map[id] = span ? span.textContent.trim() : section.textContent.trim();
        });
        return map
    }
    _getAppendixSections() {
        let map = {};
        this.wizard.querySelectorAll('#tableOfContents .is-appendix').forEach(section => {
            if (section.classList.contains('selected')) return;
            const id = section.dataset.secId || section.id.replace('h-', '');
            const span = section.querySelector('span[contenteditable="true"]');
            map[id] = span ? span.textContent.trim() : section.textContent.trim();
        });
        return map;
    }
    _getRenamedSections() {
        let map = {};
        this.wizard.querySelectorAll('#tableOfContents [contenteditable="true"]').forEach(span => {
            const id = span.closest('h1, h2, h3, h4, h5, h6').id.replace('h-', '');
            const originalTitle = span.getAttribute('data-original-title');
            const newTitle = span.textContent.trim();
            if (newTitle !== originalTitle && newTitle !== '') {
                map[id] = newTitle;
            }
        });

        let finalMap = { ...(this.renamedSecs || {}) };
        for (let id in map) {
            finalMap[id] = map[id];
        }
        for (let id in finalMap) {
            if (!finalMap[id] || finalMap[id].trim() === '') {
                delete finalMap[id];
            }
        }
        return finalMap;
    }
    _getHiddenFiguresTables() {
        let map = {};
        this.wizard.querySelectorAll('#imageCarousel .card.item-hidden').forEach(card => {
            const id = card.dataset.id;
            if (id) {
                const item = this.figures.find(f => f.id === id) || (this.hiddenFiguresTables && this.hiddenFiguresTables[id]);
                if (item) {
                    map[id] = item;
                }
            }
        });
        return map;
    }
    _getRenamedFiguresTables() {
        let map = {};
        this.wizard.querySelectorAll('#imageCarousel .figure-title-editable').forEach(span => {
            const card = span.closest('.card');
            const id = card.dataset.id;
            const originalTitle = span.getAttribute('data-original-title');
            const newTitle = span.textContent.trim();
            if (id && newTitle !== originalTitle && newTitle !== '' && newTitle !== window.WIZARD_I18N.untitled) {
                map[id] = newTitle;
            }
        });

        let finalMap = { ...(this.renamedFiguresTables || {}) };
        for (let id in map) {
            finalMap[id] = map[id];
        }
        for (let id in finalMap) {
            if (!finalMap[id] || finalMap[id].trim() === '') {
                delete finalMap[id];
            }
        }
        return finalMap;
    }
    _getEditedFiguresTablesNotes() {
        let map = {};
        this.wizard.querySelectorAll('#imageCarousel .figure-note-editable').forEach(span => {
            const card = span.closest('.card');
            const id = card ? card.dataset.id : null;
            const originalNote = span.getAttribute('data-original-note') || '';
            const newNote = span.textContent.trim();
            if (id && newNote !== originalNote && newNote !== '') {
                map[id] = newNote;
            }
        });

        let finalMap = { ...(this.editedFiguresTablesNotes || {}) };
        for (let id in map) {
            finalMap[id] = map[id];
        }
        for (let id in finalMap) {
            if (!finalMap[id] || finalMap[id].trim() === '') {
                delete finalMap[id];
            }
        }
        return finalMap;
    }
    _getEditedFiguresTablesAttribs() {
        let map = {};
        this.wizard.querySelectorAll('#imageCarousel .figure-attrib-editable').forEach(span => {
            const card = span.closest('.card');
            const id = card ? card.dataset.id : null;
            const originalAttrib = span.getAttribute('data-original-attrib') || '';
            const newAttrib = span.textContent.trim();
            if (id && newAttrib !== originalAttrib && newAttrib !== '') {
                map[id] = newAttrib;
            }
        });

        let finalMap = { ...(this.editedFiguresTablesAttribs || {}) };
        for (let id in map) {
            finalMap[id] = map[id];
        }
        for (let id in finalMap) {
            if (!finalMap[id] || finalMap[id].trim() === '') {
                delete finalMap[id];
            }
        }
        return finalMap;
    }
    async reconvertDocument(sections, regenerateCsl) {

        showLoadingMask('Reconvirtiendo documento...');
        this.selectedSections = sections || this._getSelectedSections();
        this.appendixSecs = this._getAppendixSections();
        this.renamedSecs = this._getRenamedSections();
        this.hiddenFiguresTables = this._getHiddenFiguresTables();
        this.renamedFiguresTables = this._getRenamedFiguresTables();
        this.editedFiguresTablesNotes = this._getEditedFiguresTablesNotes();
        this.editedFiguresTablesAttribs = this._getEditedFiguresTablesAttribs();
        this.ungroupedTableGroups = Array.isArray(this.ungroupedTableGroups) ? this.ungroupedTableGroups : [];
        try {
            this.xml = await $.ajax({
                url: this.engineUrl + "&op=reconvert",
                method: 'POST',
                data: {
                    secs: JSON.stringify(this.selectedSections),
                    appendixSecs: JSON.stringify(this.appendixSecs),
                    renamedSecs: JSON.stringify(this.renamedSecs),
                    hiddenFiguresTables: JSON.stringify(this.hiddenFiguresTables),
                    renamedFiguresTables: JSON.stringify(this.renamedFiguresTables),
                    editedFiguresTablesNotes: JSON.stringify(this.editedFiguresTablesNotes),
                    editedFiguresTablesAttribs: JSON.stringify(this.editedFiguresTablesAttribs),
                    ungroupedTableGroups: JSON.stringify(this.ungroupedTableGroups),
                    csl: JSON.stringify(this.csl),
                    regenerateCsl: regenerateCsl ? 1 : 0
                },
                dataType: 'xml'
            });
            hideLoadingMask();
            await this.refreshDocument();
            this.setDirty(false);
        } catch (error) {
            hideLoadingMask();
            let msg = error.message || error.statusText || 'Error desconocido.';
            if (error.status === 401 || error.status === 403 || (error.responseText && error.responseText.includes('login'))) {
                msg = 'La sesión de OJS ha expirado. Por favor, abra una nueva pestaña, inicie sesión en OJS y luego intente guardar de nuevo aquí.';
            }
            this.error('Error al reconvertir el documento: ' + msg);
        }
    }
    async refreshDocument(preloadedMarkedData = null) {

        const markedData = (preloadedMarkedData && typeof preloadedMarkedData === 'object')
            ? preloadedMarkedData
            : await $.ajax({ url: this.engineUrl + "&op=markedData", method: 'GET', dataType: 'json' });
        this.csl = markedData.csl || [];
        this.secs = markedData.secs || [];
        this.appendixSecs = (markedData.appendixSecs && !Array.isArray(markedData.appendixSecs)) ? markedData.appendixSecs : {};
        this.renamedSecs = markedData.renamedSecs || {};
        this.hiddenFiguresTables = markedData.hiddenFiguresTables || {};
        this.renamedFiguresTables = markedData.renamedFiguresTables || {};
        this.editedFiguresTablesNotes = markedData.editedFiguresTablesNotes || {};
        this.editedFiguresTablesAttribs = markedData.editedFiguresTablesAttribs || {};
        this.ungroupedTableGroups = Array.isArray(markedData.ungroupedTableGroups) ? markedData.ungroupedTableGroups : [];
        this.xmlPatches = Array.isArray(markedData.xmlPatches) ? markedData.xmlPatches : [];
        this._updateInvalidXmlPatchesBanner();

        let extractedFigures = this._extractFiguresAndTablesFromJATS();
        if (this.hiddenFiguresTables) {
            for (let id in this.hiddenFiguresTables) {
                if (!extractedFigures.some(f => f.id === id)) {
                    extractedFigures.push(this.hiddenFiguresTables[id]);
                }
            }
        }
        this.figures = extractedFigures;

        // Count figures without title
        const carouselEl = this.wizard.querySelector('#imageCarousel');
        carouselEl.innerHTML = '';
        carouselEl.appendChild(this._createCarouselHTML(this.figures));

        this._updateFiguresCounter();
        const tocEl = this.wizard.querySelector('#tableOfContents');
        if (tocEl && this.xml) {
            this.index = this._extractIndexFromJATS();
            tocEl.innerHTML = '';
            tocEl.appendChild(this._convertIndexToHTML(this.index));
        }
        $('#referenceCards').html(this._generateReferenceForms(this.csl));
        $('#articleText').html(this._xmlToHTML(this.xml));
        this._setTooltipsListeners();
        this.loadCitations(this.csl);
    }
    _updateFiguresCounter() {
        let totalActive = 0;
        let missingTitles = 0;
        const cards = this.wizard.querySelectorAll('#imageCarousel .card');

        cards.forEach(card => {
            const isHidden = card.classList.contains('item-hidden');
            if (!isHidden) {
                totalActive++;
                const titleSpan = card.querySelector('.figure-title-editable');
                const titleText = titleSpan ? titleSpan.textContent.trim() : '';
                if (!titleText || titleText === window.WIZARD_I18N.untitled) {
                    missingTitles++;
                }
            }
        });

        const header = this.wizard.querySelector('#figures-counter-heading');
        if (!header) return;

        header.innerHTML = 'Se han detectado ' + this.figures.length + ' elementos en el documento';
        if (missingTitles > 0) {
            header.innerHTML += `<span class="no-titles-tag">${missingTitles} ${window.WIZARD_I18N.noTitleSuffix}</span>`;
        } else if (totalActive > 0) {
            header.innerHTML += ' <span class="titles-tag">Todos los elementos tienen título.</span>';
        }
    }
    async loadDocuments() {
        const loadingText = (window.WIZARD_I18N && window.WIZARD_I18N.loadingDocument) || 'Cargando documento...';
        showLoadingMask(loadingText);
        let needsReconvert = false;
        try {
            const initData = await $.ajax({
                url: this.engineUrl + "&op=init_data",
                method: 'GET',
                dataType: 'json'
            });

            if (!initData || typeof initData.xml !== 'string' || initData.xml.trim() === '') {
                throw new Error('Empty XML in init_data response');
            }

            const parser = new DOMParser();
            const parsedXml = parser.parseFromString(initData.xml, 'application/xml');
            if (parsedXml.querySelector('parsererror')) {
                throw new Error('Invalid XML returned by server');
            }
            this.xml = parsedXml;

            if (initData.frontMeta) {
                this._applyFrontMetaPayload(initData.frontMeta);
                this.setFrontMetaDirty(false);
            }
            if (initData.affiliations) {
                this._applyAffiliationsPayload(initData.affiliations);
                this.setAffiliationsDirty(false);
            }

            await this.refreshDocument(initData.markedData || {});
            needsReconvert = !this.xml.querySelector('publisher');
        } finally {
            hideLoadingMask();
        }

        if (needsReconvert) {
            await this.reconvertDocument();
        }
    }
    _setTooltipsListeners() {

        function showTooltip(xrefElement, referenceContent) {

            if (xrefElement.tooltip) return; // Si ya hay un tooltip, no hacemos nada
            const tooltip = document.createElement('div');
            tooltip.style.position = 'absolute';
            tooltip.style.backgroundColor = 'rgba(0, 0, 0, 0.7)';
            tooltip.style.color = 'white';
            tooltip.style.padding = '5px';
            tooltip.style.borderRadius = '3px';
            tooltip.innerHTML = referenceContent;

            // Obtener posición del <xref>
            const rect = xrefElement.getBoundingClientRect();
            tooltip.style.top = `${rect.top + 30 + window.scrollY}px`; // 30px arriba del elemento
            tooltip.style.left = `${rect.left + window.scrollX}px`;

            // Agregar tooltip al body
            document.body.appendChild(tooltip);
            tooltip.addEventListener('mouseenter', (event) => {
                xrefElement.retain = true;
            });
            tooltip.addEventListener('mouseout', (event) => {
                xrefElement.retain = false;
                hideTooltip(xrefElement);
            });
            // Almacenamos el tooltip para poder eliminarlo después
            xrefElement.tooltip = tooltip;
        }

        // Función para ocultar el tooltip
        function hideTooltip(xrefElement) {

            if (xrefElement.tooltip) {
                document.body.removeChild(xrefElement.tooltip);
                xrefElement.tooltip = null;
            }
        }
        const xrefElements = this.wizard.querySelectorAll('xref');

        xrefElements.forEach(xrefElement => {
            xrefElement.addEventListener('click', () => {
                if (xrefElement.deletable) {
                    xrefElement.replaceWith(xrefElement.textContent);
                    this.csl[xrefElement.cslIndex]._citations = this.csl[xrefElement.cslIndex]._citations.filter(citation => citation !== xrefElement.textContent);
                    this.setDirty(true);
                }
            });
            xrefElement.addEventListener('mouseover', () => {
                const rid = xrefElement.getAttribute('rid'); // Por ejemplo: "bib1"
                if (!rid) return; // Si no hay atributo rid, no hacemos nada
                const index = parseInt(rid.replace('bib', ''), 10) - 1; // Extraemos el número y restamos 1

                // Aseguramos que el índice sea válido
                if (index >= 0 && index < this.csl.length) {
                    let referenceContent = this.csl[index].note;
                    // find if xrefElement.textContent is in this.csl[index]._citations

                    if (Array.isArray(this.csl[index]._citations) && this.csl[index]._citations.includes(xrefElement.textContent)) {
                        console.log(this.csl[index]._citations);
                        xrefElement.deletable = true;
                        xrefElement.cslIndex = index;
                        referenceContent += ('<div style="font-size:0.8em;margin-top:5px;color:#ccc;">(<span class="fa-solid fa-trash"></span>Click para eliminar)</div>');
                    } else {
                        xrefElement.deletable = false;
                    }
                    //Add remove button to referenceContent

                    showTooltip(xrefElement, referenceContent);
                }
            });

            xrefElement.addEventListener('mouseout', () => {
                setTimeout(() => {
                    if (!xrefElement.retain) hideTooltip(xrefElement);
                }, 1000);
            });
        });
    }
    _updateSteps() {
        this.steps.forEach((step, index) => {
            const circle = step.querySelector(".circle");
            if (index < this.currentStep) {
                step.classList.add("completed");
                step.classList.remove("active");
                step.removeAttribute("aria-current");
                circle.innerHTML = '<i class="fa-solid fa-check"></i>';
            } else if (index === this.currentStep) {
                step.classList.add("active");
                step.classList.remove("completed");
                step.setAttribute("aria-current", "step");
                circle.textContent = index + 1;
            } else {
                step.classList.remove("completed", "active");
                step.removeAttribute("aria-current");
                circle.textContent = index + 1;
            }
        });
    }
    _showSearchNavigationPanel(container, searchString, spans) {
        if (spans.length === 0) return;

        let currentIndex = 0;

        // Función para actualizar la clase 'active'
        function updateActiveSpan() {
            spans.forEach(span => span.classList.remove('active'));
            spans[currentIndex].classList.add('active');
        }

        // Marcar el primer span como activo sin forzar el scroll
        updateActiveSpan();

        // Crear el panel si no existe
        let existingPanel = document.getElementById('search-nav-panel');
        if (existingPanel) {
            existingPanel.remove();
        }

        const panel = document.createElement('div');
        panel.id = 'search-nav-panel';
        panel.style.position = 'fixed';
        panel.style.bottom = '0';
        panel.style.left = '0';
        panel.style.right = '0';
        panel.style.backgroundColor = '#007bff'; // Azul
        panel.style.color = 'white';
        panel.style.boxShadow = '0 -2px 10px rgba(0,0,0,0.5)';
        panel.style.display = 'flex';
        panel.style.alignItems = 'center';
        panel.style.justifyContent = 'space-between';
        panel.style.padding = '10px 20px';
        panel.style.fontFamily = 'Arial, sans-serif';
        panel.style.transition = 'transform 0.3s ease';
        panel.style.transform = 'translateY(100%)';

        requestAnimationFrame(() => {
            panel.style.transform = 'translateY(0)';
        });

        const info = document.createElement('div');
        info.textContent = `Encontradas ${spans.length} coincidencias de "${searchString}"`;

        const controls = document.createElement('div');
        controls.style.display = 'flex';
        controls.style.alignItems = 'center';
        controls.style.gap = '10px';

        const upButton = document.createElement('button');
        upButton.classList.add('panel-button');
        upButton.innerHTML = '▲';


        const downButton = document.createElement('button');
        downButton.innerHTML = '▼';
        downButton.classList.add('panel-button');


        const indicator = document.createElement('div');
        indicator.classList.add('panel-indicator');
        indicator.textContent = `${currentIndex + 1} / ${spans.length}`;

        const assignButton = document.createElement('button');
        assignButton.textContent = 'Asignar referencia';
        assignButton.style.cursor = 'pointer';
        assignButton.style.width = '160px';
        assignButton.style.padding = '5px 10px';
        assignButton.style.background = 'transparent';
        assignButton.style.color = 'white';
        assignButton.style.textDecoration = 'underline';
        assignButton.style.border = 'none';
        assignButton.style.borderRadius = '5px';

        const closeButton = document.createElement('button');
        closeButton.innerHTML = '❌';
        closeButton.classList.add('panel-button');


        controls.appendChild(upButton);
        controls.appendChild(downButton);
        controls.appendChild(indicator);
        controls.appendChild(assignButton);
        controls.appendChild(closeButton);

        panel.appendChild(info);
        panel.appendChild(controls);
        document.body.appendChild(panel);

        // Funciones auxiliares
        function updateIndicator() {
            indicator.textContent = `${currentIndex + 1} / ${spans.length}`;
        }

        function scrollToCurrentSpan() {
            spans[currentIndex].scrollIntoView({ behavior: 'smooth', block: 'center' });
            updateActiveSpan();
        }

        // Eventos
        upButton.addEventListener('click', () => {
            if (currentIndex > 0) {
                currentIndex--;
                scrollToCurrentSpan();
                updateIndicator();
            }
        });

        downButton.addEventListener('click', () => {
            if (currentIndex < spans.length - 1) {
                currentIndex++;
                scrollToCurrentSpan();
                updateIndicator();
            }
        });
        assignButton.addEventListener('click', () => {
            this._setCitationModalHeader(this.selectedText);
            var modal = new bootstrap.Modal(document.getElementById('citationModal'));
            modal.show();
        });
        closeButton.addEventListener('click', () => this.hideSearchNavigationPanel(container));
        this._panel = panel;
    }
    _setCitationModalHeader(selectedText) {
        const labelEl = document.getElementById('citationModalLabel');
        if (!labelEl) return;

        const copyTitle = (window.WIZARD_I18N && window.WIZARD_I18N.copyToClipboard) || 'Copiar al portapapeles';
        const copiedTitle = (window.WIZARD_I18N && window.WIZARD_I18N.copied) || '¡Copiado!';

        labelEl.textContent = 'Asignar referencia para: ';

        const badge = document.createElement('span');
        badge.className = 'badge bg-secondary';
        badge.textContent = selectedText;
        labelEl.appendChild(badge);

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'btn btn-sm btn-link text-secondary p-0 ms-2';
        copyBtn.style.verticalAlign = 'middle';
        copyBtn.style.textDecoration = 'none';
        copyBtn.title = copyTitle;
        copyBtn.setAttribute('aria-label', copyTitle);
        copyBtn.innerHTML = '<i class="fa-regular fa-copy"></i>';

        copyBtn.addEventListener('mousedown', (e) => {
            e.stopPropagation();
        });

        copyBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            e.stopPropagation();
            try {
                if (navigator.clipboard && window.isSecureContext) {
                    await navigator.clipboard.writeText(selectedText);
                } else {
                    const textArea = document.createElement('textarea');
                    textArea.value = selectedText;
                    textArea.style.position = 'fixed';
                    textArea.style.left = '-9999px';
                    document.body.appendChild(textArea);
                    textArea.focus();
                    textArea.select();
                    document.execCommand('copy');
                    document.body.removeChild(textArea);
                }
                copyBtn.innerHTML = '<i class="fa-solid fa-check text-success"></i>';
                copyBtn.title = copiedTitle;
                setTimeout(() => {
                    copyBtn.innerHTML = '<i class="fa-regular fa-copy"></i>';
                    copyBtn.title = copyTitle;
                }, 1500);
            } catch (err) {
                console.error('Error copying text to clipboard:', err);
            }
        });

        labelEl.appendChild(copyBtn);
    }
    hideSearchNavigationPanel(container) {
        const isHighlightYears = $('#highlight-years').is(':checked');
        if (isHighlightYears) {
            $('#highlight-years').prop('checked', false).trigger('change');
        }

        this._clearSearchMatches(container);

        if (isHighlightYears) {
            $('#highlight-years').prop('checked', true).trigger('change');
        }

        this._panel.style.transform = 'translateY(100%)';
        setTimeout(() => {
            this._panel.remove();
            this._panel = null;
        }, 300);
    }
    _replaceCoincidencesWithXref(parentElement, N) {
        const spans = parentElement.querySelectorAll('span.coincidence');
        spans.forEach(span => {
            const contenido = span.textContent;
            const xref = document.createElement('xref');
            xref.setAttribute('ref-type', 'bibr');
            xref.setAttribute('rid', `bib${N}`);
            xref.textContent = contenido;
            span.replaceWith(xref);
        });
    }

    _highlightSearchMatches(container, searchString) {
        searchString = searchString.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(searchString, 'gi'); // Crear una expresión regular para la búsqueda

        const spans = [];

        // Función recursiva para recorrer los elementos
        function searchAndHighlight(element) {
            // Si el elemento tiene texto, procesarlo
            if (element.nodeType === Node.TEXT_NODE) {
                const textContent = element.textContent;
                const match = textContent.match(regex);

                if (match) {
                    let newText = textContent;
                    // Crear un contenedor temporal para el nuevo contenido con el texto marcado
                    const tempDiv = document.createElement('div');
                    tempDiv.innerHTML = newText.replace(regex, match => `<span class="coincidence">${match}</span>`);

                    // Reemplazar el texto original por el nuevo
                    Array.from(tempDiv.childNodes).forEach(child => {
                        if (child.nodeType === Node.ELEMENT_NODE && child.tagName.toLowerCase() === 'span') {
                            spans.push(child); // Almacenar los nuevos <span> creados
                        }
                        element.parentNode.insertBefore(child, element);
                    });
                    element.parentNode.removeChild(element);
                }
            }

            // Recorrer los elementos hijos
            Array.from(element.childNodes).forEach(child => {
                searchAndHighlight(child);
            });
        }

        // Comenzar la búsqueda desde el contenedor (por ejemplo, el div que contiene el contenido convertido)
        searchAndHighlight(container);

        return spans;
    }
    _clearSearchMatches(container) {
        // Buscar todos los <span class="coincidence"> dentro del contenedor
        const highlightedSpans = container.querySelectorAll('span.coincidence');

        // Reemplazar cada <span> por su texto

        // Reemplazar cada <span> por su texto (creando un nodo de texto)
        highlightedSpans.forEach(span => {
            const textNode = document.createTextNode(span.textContent);
            span.parentNode.replaceChild(textNode, span);
        });

        // Fusionar nodos de texto adyacentes en todo el subtree del contenedor
        container.normalize();
    }
    isDirty() {
        return Boolean(this.dirty || this.affiliationsDirty || this.frontMetaDirty);
    }

    async flushPendingChanges() {
        if (this.frontMetaDirty) {
            const savedFront = await this.saveFrontMeta(false);
            if (!savedFront) {
                return false;
            }
        }
        if (this.affiliationsDirty) {
            const saved = await this.saveAffiliations(false);
            if (!saved) {
                return false;
            }
        }
        if (this.dirty) {
            await this.reconvertDocument();
        }
        return true;
    }

    async init() {
        this.setDirty(false);
        this.setFrontMetaDirty(false);
        this.setAffiliationsDirty(false);
        this._initFrontMetaListeners();
        this._initAffiliationsListeners();
        $('.header-step').click(async (event) => {
            const targetIndex = parseInt(event.currentTarget.dataset.index, 10);
            if (isNaN(targetIndex) || targetIndex === this.currentStep) {
                return;
            }
            const ok = await this.flushPendingChanges();
            if (!ok) return;
            this.showStep(targetIndex);
            if (this._panel) {
                this.hideSearchNavigationPanel($('#articleText')[0]);
            }
        });
        $('.next-step').click(async () => {
            if (this.currentStep < this.steps.length - 1) {
                const ok = await this.flushPendingChanges();
                if (!ok) return;
                this.showStep(this.currentStep + 1);
            }
        });
        $('.prev-step').click(async () => {
            if (this.currentStep > 0) {
                const ok = await this.flushPendingChanges();
                if (!ok) return;
                this.showStep(this.currentStep - 1);

                if (this._panel) {
                    this.hideSearchNavigationPanel($('#articleText')[0]);
                }
            }
        });
        $('#update-doc-form input').change(async (event) => {
            if (Array.isArray(this.xmlPatches) && this.xmlPatches.length > 0) {
                const warnMsg = (window.WIZARD_I18N && window.WIZARD_I18N.uploadDocXmlPatchesWarning) ||
                    'Este documento contiene personalizaciones manuales de XML. Al subir un nuevo DOCX, es posible que algunas personalizaciones se pierdan o queden invalidadas y deberá revisarlas en el Editor XML. ¿Desea continuar?';
                if (!confirm(warnMsg)) {
                    event.target.value = '';
                    return;
                }
            }
            if (this.frontMetaDirty) {
                await this.saveFrontMeta(false);
            }
            if (this.affiliationsDirty) {
                await this.saveAffiliations(false);
            }
            showLoadingMask('Reconvirtiendo documento...');
            const form = document.getElementById('update-doc-form');
            const stateFields = {
                secs: JSON.stringify(this._getSelectedSections()),
                appendixSecs: JSON.stringify(this._getAppendixSections()),
                renamedSecs: JSON.stringify(this._getRenamedSections()),
                hiddenFiguresTables: JSON.stringify(this._getHiddenFiguresTables()),
                renamedFiguresTables: JSON.stringify(this._getRenamedFiguresTables()),
                editedFiguresTablesNotes: JSON.stringify(this._getEditedFiguresTablesNotes()),
                editedFiguresTablesAttribs: JSON.stringify(this._getEditedFiguresTablesAttribs()),
                ungroupedTableGroups: JSON.stringify(Array.isArray(this.ungroupedTableGroups) ? this.ungroupedTableGroups : []),
                csl: JSON.stringify(this.csl)
            };
            Object.entries(stateFields).forEach(([name, value]) => {
                let input = form.querySelector(`input[name="${name}"]`);
                if (!input) {
                    input = document.createElement('input');
                    input.type = 'hidden';
                    input.name = name;
                    form.appendChild(input);
                }
                input.value = value;
            });
            this.setDirty(false);
            $('#update-doc-form').submit();
        });
        $('#do-automark').click(() => {
            $('#automark-options').toggle();
        });
        $('#save-button').click(async () => {
            await this.flushPendingChanges();
        });
        $('#regenerate-references').click(async (event) => {
            await this.reconvertDocument(null, true);
        });
        $('#finish-button').click(async () => {
            this.showOption('preview', '_preview');
            //window.location.href = '?op=finish';
            // Aquí puedes agregar la lógica para finalizar el proceso
        });
        $('#recover-index').click(async () => {
            await this.reconvertDocument('');
            window.location.reload();
        });
        $('#save-ojs').click(async () => {
            if (this.isDirty()) {
                if (confirm(window.WIZARD_I18N.confirmUnvalidated)) {
                    const ok = await this.flushPendingChanges();
                    if (!ok) return;
                    location.href = '?op=save_ojs';
                }
            } else {
                location.href = '?op=save_ojs';
            }

            //window.location.href = '?op=finish';
            // Aquí puedes agregar la lógica para finalizar el proceso
        });

        // Manejar clics en bloques de citación
        $('.citation-block').click(() => {
            $('.citation-block').removeClass('selected');
            $(this).addClass('selected');
        });
        // Manejar la selección de texto y abrir la modal
        $('#articleText').on('mouseup', () => {
            this.selectedText = window.getSelection().toString().trim();
            if (this.selectedText.length > 0) {
                const isHighlightYears = $('#highlight-years').is(':checked');
                if (isHighlightYears) {
                    $('#highlight-years').prop('checked', false).trigger('change');
                }

                this._clearSearchMatches($('#articleText')[0]);
                let spans = this._highlightSearchMatches($('#articleText')[0], this.selectedText);

                if (isHighlightYears) {
                    $('#highlight-years').prop('checked', true).trigger('change');
                }

                if (spans.length > 0) {
                    this._showSearchNavigationPanel($('#articleText')[0], this.selectedText, spans);
                    console.log('Encontradas ' + spans.length + ' coincidencias');

                    this._setCitationModalHeader(this.selectedText);
                    let modalEl = document.getElementById('citationModal');
                    let modal = bootstrap.Modal.getInstance(modalEl) || new bootstrap.Modal(modalEl);
                    modal.show();
                }
            }
        });
        $('.menu-option').click(async (event) => {
            const target = $(event.currentTarget);
            if (target.is('#show-preview')) {
                this.showOption('preview', '_preview');
            } else if (target.is('#show-xml')) {
                this.showOption('xml', '_xml');
            } else if (target.is('#edit-xml')) {
                const ok = await this.flushPendingChanges();
                if (!ok) return;
                this.openXmlEditorModal();
            } else if (target.is('#download-workdir') || target.is('#save-zip')) {
                this.showOption('workdir');
            } else if (target.is('#ojs-zip')) {
                this.showOption('ojs_zip', '_self');
            } else if (target.is('#save-marked')) {
                const ok = await this.flushPendingChanges();
                if (!ok) return;
                await $.ajax({
                    url: this.engineUrl + '&op=save_mark'
                });
                alert(window.WIZARD_I18N.saveSuccess || "Marcado guardado correctamente");
            } else if (target.is('#cancel-wizard')) {
                event.preventDefault();
                if (confirm(window.WIZARD_I18N.confirmCancel)) {
                    this.close();
                }
            }
        });

        const container = document.getElementById('citationBlocks'); // o el selector que uses

        container.addEventListener('click', (event) => {

            const citationBlock = event.target.closest('.citation-block');
            if (citationBlock && container.contains(citationBlock)) {
                const blocks = Array.from(container.querySelectorAll('.citation-block'));
                blocks.forEach(block => block.classList.remove('selected'));
                const index = blocks.indexOf(citationBlock);
                citationBlock.classList.add('selected');
                this.selectedCitation = index;
                console.log('Bloque pulsado:', index); // index empieza en 0
            }
        });
        // Manejar la aceptación de la cita
        $('#acceptCitation').click(() => {
            if (!this.csl[this.selectedCitation]._citations) {
                this.csl[this.selectedCitation]._citations = [];
            }
            this.csl[this.selectedCitation]._citations.push(this.selectedText);

            const isHighlightYears = $('#highlight-years').is(':checked');
            if (isHighlightYears) {
                $('#highlight-years').prop('checked', false).trigger('change');
            }

            this._replaceCoincidencesWithXref($('#articleText')[0], this.selectedCitation + 1);
            this._clearSearchMatches($('#articleText')[0]);

            if (isHighlightYears) {
                $('#highlight-years').prop('checked', true).trigger('change');
            }

            this._panel.remove();
            this._panel = null;
            this._setTooltipsListeners();
            this.setDirty(true);
            window.getSelection().removeAllRanges();
        });
        //this.updateNavigationButtons();
        this.showStep(this.currentStep);
        this._initXmlEditorModalBridge();
        window.addEventListener('beforeunload', (e) => {
            if (this.isDirty()) {
                // Establecer returnValue muestra un diálogo de confirmación en navegadores compatibles
                e.preventDefault(); // Necesario para algunos navegadores
                e.returnValue = ''; // El valor real ya no se usa, pero debe establecerse
                // El navegador mostrará un mensaje por defecto, no el tuyo
            }
        });

        $('#referenceSearch').on('keyup', function () {
            const searchTerm = $(this).val().toLowerCase();
            $('#citationBlocks .citation-block').each(function () {
                const text = $(this).text().toLowerCase();
                if (text.includes(searchTerm)) {
                    $(this).show();
                } else {
                    $(this).hide();
                }
            });
        });

        $('#citationModal').on('shown.bs.modal', function () {
            $('#referenceSearch').trigger('focus');
        });

        $('#citationModal').on('hidden.bs.modal', function () {
            $('#referenceSearch').val('');
            $('#citationBlocks .citation-block').show();
        });

        // Hacer la modal arrastrable
        let isDragging = false;
        let currentX = 0, currentY = 0;
        let initialX = 0, initialY = 0;
        let xOffset = 0, yOffset = 0;

        const modalHeader = document.getElementById('citationModalHeader');
        const modalContent = document.getElementById('citationModalContent');

        if (modalHeader && modalContent) {
            modalHeader.addEventListener("mousedown", dragStart);
            document.addEventListener("mouseup", dragEnd);
            document.addEventListener("mousemove", drag);

            function dragStart(e) {
                if (e.target.closest('button, .btn-close')) {
                    return;
                }
                initialX = e.clientX - xOffset;
                initialY = e.clientY - yOffset;
                if (e.target === modalHeader || modalHeader.contains(e.target)) {
                    isDragging = true;
                }
            }

            function dragEnd(e) {
                if (isDragging) {
                    initialX = currentX;
                    initialY = currentY;
                    isDragging = false;
                }
            }

            function drag(e) {
                if (isDragging) {
                    e.preventDefault();
                    currentX = e.clientX - initialX;
                    currentY = e.clientY - initialY;
                    xOffset = currentX;
                    yOffset = currentY;
                    setTranslate(currentX, currentY, modalContent);
                }
            }

            function setTranslate(xPos, yPos, el) {
                el.style.transform = `translate3d(${xPos}px, ${yPos}px, 0)`;
            }

            $('#citationModal').on('hidden.bs.modal', function () {
                currentX = 0; currentY = 0; xOffset = 0; yOffset = 0;
                setTranslate(0, 0, modalContent);
            });
        }

        // Resaltar años
        $('#highlight-years').on('change', function () {
            if ($(this).is(':checked')) {
                const articleText = document.getElementById('articleText');
                if (articleText) {
                    const regex = /\b\d{4}\b/g;
                    const highlightFn = function (node) {
                        if (node.nodeType === Node.TEXT_NODE) {
                            const textContent = node.textContent;
                            if (regex.test(textContent)) {
                                const tempDiv = document.createElement('div');
                                tempDiv.innerHTML = textContent.replace(/\b(\d{4})\b/g, '<span class="year-highlight" style="background-color: yellow;">$1</span>');
                                Array.from(tempDiv.childNodes).forEach(child => {
                                    node.parentNode.insertBefore(child, node);
                                });
                                node.parentNode.removeChild(node);
                            }
                        } else if (node.nodeType === Node.ELEMENT_NODE && !node.classList.contains('year-highlight')) {
                            Array.from(node.childNodes).forEach(highlightFn);
                        }
                    };
                    Array.from(articleText.childNodes).forEach(highlightFn);
                }
            } else {
                const container = document.getElementById('articleText');
                if (container) {
                    const highlights = container.querySelectorAll('span.year-highlight');
                    highlights.forEach(span => {
                        const textNode = document.createTextNode(span.textContent);
                        span.parentNode.replaceChild(textNode, span);
                    });
                    container.normalize();
                }
            }
        });

        // Keep session alive every 2 minutes
        setInterval(() => {
            $.ajax({
                url: this.engineUrl + "&op=ping",
                method: 'GET',
                cache: false
            }).fail((jqXHR) => {
                console.error("Keep-alive ping failed. Session might be expired.", jqXHR);
            });
        }, 1000 * 60 * 2);
    }
    setDirty(dirty) {
        this.dirty = Boolean(dirty);
        this._syncDirtyUI();
    }
    setFrontMetaDirty(dirty) {
        this.frontMetaDirty = Boolean(dirty);
        this._syncDirtyUI();
    }
    setAffiliationsDirty(dirty) {
        this.affiliationsDirty = Boolean(dirty);
        this._syncDirtyUI();
    }
    _syncDirtyUI() {
        const anyDirty = this.isDirty();
        $(document.body).toggleClass('dirty', anyDirty);
        $('#save-button').prop('disabled', !anyDirty);
        $('#save-button').toggleClass('disabled', !anyDirty);
        $('#save-button').css('opacity', anyDirty ? 1 : 0);
    }
    async showOption(option, target) {
        const ok = await this.flushPendingChanges();
        if (!ok) return;
        window.open(this.engineUrl + '&op=' + option, target);
    }
    showStep(stepNumber) {
        $('.step').removeClass('active');
        $('#step' + stepNumber).addClass('active');
        this.currentStep = stepNumber;
        window.location.hash = stepNumber == 0 ? '' : '#' + stepNumber;
        this._updateSteps();
        this.updateNavigationButtons();
    }

    updateNavigationButtons() {
        if (this.currentStep === 0) {
            $('.navigation-buttons .prev-step').prop('disabled', true);
            $('.navigation-buttons .next-step').show();
            $('.navigation-buttons #finish-button').hide();
        } else if (this.currentStep === this.steps.length - 1) {
            $('.navigation-buttons .prev-step').prop('disabled', false);
            $('.navigation-buttons .next-step').hide();
            $('.navigation-buttons #finish-button').show();
            if (this._mode == 'popup') {
                //$('.navigation-buttons #save-ojs').show();
            }
        } else {
            $('.navigation-buttons .prev-step').prop('disabled', false);
            $('.navigation-buttons .next-step').show();
            $('.navigation-buttons #finish-button').hide();
        }

        if (this.currentStep === this.steps.length - 1) {
            $('#highlight-years-container').show();
        } else {
            $('#highlight-years-container').hide();
        }
    }


    loadCitations(citationReferences) {
        var citationBlocks = '';
        citationReferences.forEach(function (ref, index) {
            citationBlocks += `
                <div class="citation-block small" data-ref="${index}">
                    ${ref.note}
                </div>
            `;
        });
        $('#citationBlocks').html(citationBlocks);

    }
    _extractIndexFromJATS() {

        const index = [];

        function parseSection(sectionElement, level = 1) {
            const titleElement = sectionElement.querySelector(":scope > title");
            if (titleElement) {
                index.push({
                    level: level,
                    title: titleElement.textContent.trim(),
                    id: sectionElement.getAttribute("id") || null,
                    isAppendix: false
                });
            }

            const subsections = sectionElement.querySelectorAll(":scope > sec");
            subsections.forEach(subsection => parseSection(subsection, level + 1));
        }

        const sections = this.xml.querySelectorAll("body > sec");
        sections.forEach(section => parseSection(section));

        // Also include appendices in <back><app-group><app> so users can inspect, rename, or unmark them
        const appendixEntries = Object.entries(this.appendixSecs || {});
        const usedSecIds = new Set();
        const apps = this.xml.querySelectorAll("back > app-group > app");
        apps.forEach((appEl, idx) => {
            const appId = appEl.getAttribute("id") || `app${idx + 1}`;
            const labelEl = appEl.querySelector(":scope > label");
            const titleEl = appEl.querySelector(":scope > title");
            const labelText = labelEl ? labelEl.textContent.trim() : "";
            const titleText = titleEl ? titleEl.textContent.trim() : "";
            let displayTitle = "";
            if (labelText && titleText) {
                const sep = /[.:–—-]$/.test(labelText) ? " " : ". ";
                displayTitle = labelText + sep + titleText;
            } else {
                displayTitle = labelText || titleText || appId;
            }

            // Resolve original body secId from marked_data.appendixSecs (match by title first, then order)
            let origSecId = null;
            for (const [sId, sTitle] of appendixEntries) {
                if (!usedSecIds.has(sId) && String(sTitle).trim() === displayTitle) {
                    origSecId = sId;
                    break;
                }
            }
            if (!origSecId) {
                for (const [sId] of appendixEntries) {
                    if (!usedSecIds.has(sId)) {
                        origSecId = sId;
                        break;
                    }
                }
            }
            if (origSecId) {
                usedSecIds.add(origSecId);
            }

            index.push({
                level: 1,
                title: displayTitle,
                id: appId,
                secId: origSecId || appId,
                isAppendix: true
            });

            const subsections = appEl.querySelectorAll(":scope > sec");
            subsections.forEach(subsection => parseSection(subsection, 2));
        });

        return index;
    }
    _mergeIndexWithActualSecs(index) {
        if (!Array.isArray(index)) {
            throw new Error("El índice debe ser un array.");
        }

        const actualSecs = Object.keys(this.secs) || {};
        while (actualSecs.length > 0) {
            const sec = actualSecs.shift();
            // Introducir sec en posición index segun orden alfabético de item.id
            const item = {
                id: sec,
                title: this.secs[sec],
                checked: true,
                level: 1 // Asumimos que es un nivel 1, se puede ajustar según sea necesario
            };
            // Buscar la posición correcta para insertar el nuevo item
            let pos = index.findIndex(i => i.id > item.id);
            if (pos === -1) {
                pos = index.length; // Si no se encuentra, añadir al final
            }
            index.splice(pos, 0, item);
        }
        return index;
    }
    _convertIndexToHTML(index) {
        if (this.secs) {
            index = this._mergeIndexWithActualSecs(index);
        }
        const PRE_SELECTED_TITLES = {
            "Abstract": true,
            "Resumen": true,
            "Referencias": true,
            "Bibliografía": true,
            "References": true,
            "Bibliography": true,
        }
        if (!Array.isArray(index)) {
            throw new Error("El índice debe ser un array.");
        }

        const container = document.createElement("div");
        const i18n = window.WIZARD_I18N || {};

        const closeAllMenus = (exceptMenu = null) => {
            container.querySelectorAll('.toc-menu-popover.open').forEach(menu => {
                if (menu !== exceptMenu) {
                    menu.classList.remove('open');
                    const trigger = menu.previousElementSibling;
                    if (trigger) trigger.setAttribute('aria-expanded', 'false');
                }
            });
        };

        if (this._tocOutsideClickHandler) {
            document.removeEventListener('click', this._tocOutsideClickHandler);
        }
        this._tocOutsideClickHandler = (e) => {
            if (!e.target || !e.target.closest('.toc-menu-wrap')) {
                document.querySelectorAll('#tableOfContents .toc-menu-popover.open').forEach(menu => {
                    menu.classList.remove('open');
                    const trigger = menu.previousElementSibling;
                    if (trigger) trigger.setAttribute('aria-expanded', 'false');
                });
            }
        };
        document.addEventListener('click', this._tocOutsideClickHandler);

        index.forEach(item => {
            const heading = document.createElement(`h${Math.min(item.level, 6)}`); // Máximo h6
            heading.id = 'h-' + item.id;
            if (item.secId) {
                heading.dataset.secId = item.secId;
            }

            const titleSpan = document.createElement('span');
            titleSpan.textContent = item.title;
            titleSpan.setAttribute('contenteditable', 'true');
            titleSpan.setAttribute('data-original-title', item.title);
            titleSpan.style.cursor = 'text';
            titleSpan.style.outline = 'none';
            titleSpan.style.display = 'inline-block';
            titleSpan.style.minWidth = '50px';

            titleSpan.addEventListener('input', () => {
                this.setDirty(true);
            });

            if (item.level === 1) {
                // Options menu (vertical 3-dots) replacing the old checkbox
                const menuWrap = document.createElement("span");
                menuWrap.className = "toc-menu-wrap";

                const menuBtn = document.createElement("button");
                menuBtn.type = "button";
                menuBtn.className = "toc-menu-btn";
                menuBtn.setAttribute("aria-haspopup", "true");
                menuBtn.setAttribute("aria-expanded", "false");
                menuBtn.setAttribute("aria-label", i18n.tocOptions || "Opciones de sección");
                menuBtn.title = i18n.tocOptions || "Opciones de sección";
                menuBtn.innerHTML = '<i class="fa-solid fa-ellipsis-vertical" aria-hidden="true"></i>';

                const menuPopover = document.createElement("div");
                menuPopover.className = "toc-menu-popover";
                menuPopover.setAttribute("role", "menu");

                const toggleHideBtn = document.createElement("button");
                toggleHideBtn.type = "button";
                toggleHideBtn.className = "toc-menu-item toc-action-hide";
                toggleHideBtn.setAttribute("role", "menuitem");

                const toggleAppBtn = document.createElement("button");
                toggleAppBtn.type = "button";
                toggleAppBtn.className = "toc-menu-item toc-action-appendix";
                toggleAppBtn.setAttribute("role", "menuitem");

                menuPopover.appendChild(toggleHideBtn);
                menuPopover.appendChild(toggleAppBtn);
                menuWrap.appendChild(menuBtn);
                menuWrap.appendChild(menuPopover);

                // Read-only badge shown only when marked as appendix
                const appTag = document.createElement("span");
                appTag.className = "toc-appendix-tag";
                appTag.textContent = i18n.appendixToggle || "Apéndice";
                appTag.title = i18n.appendixToggleHint || "Se moverá a <back> tras las referencias";

                const syncVisualState = () => {
                    const isHidden = heading.classList.contains("selected");
                    const isApp = heading.classList.contains("is-appendix");

                    toggleHideBtn.innerHTML = isHidden
                        ? '<i class="fa-regular fa-eye" aria-hidden="true"></i> ' + (i18n.tocShowSection || "Mostrar sección")
                        : '<i class="fa-regular fa-eye-slash" aria-hidden="true"></i> ' + (i18n.tocHideSection || "Ocultar sección");

                    toggleAppBtn.innerHTML = isApp
                        ? '<i class="fa-solid fa-check" aria-hidden="true"></i> ' + (i18n.tocUnmarkAppendix || "Quitar de apéndices")
                        : '<i class="fa-solid fa-paperclip" aria-hidden="true"></i> ' + (i18n.tocMarkAppendix || "Marcar como apéndice");

                    toggleAppBtn.classList.toggle("active", isApp);
                    appTag.style.display = isApp ? "inline-flex" : "none";
                };

                menuBtn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    const willOpen = !menuPopover.classList.contains("open");
                    closeAllMenus(menuPopover);
                    menuPopover.classList.toggle("open", willOpen);
                    menuBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
                });

                toggleHideBtn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    const nextHidden = !heading.classList.contains("selected");
                    heading.classList.toggle("selected", nextHidden);
                    if (nextHidden) {
                        heading.classList.remove("is-appendix");
                    }
                    syncVisualState();
                    closeAllMenus();
                    this.setDirty(true);
                });

                toggleAppBtn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    const nextApp = !heading.classList.contains("is-appendix");
                    heading.classList.toggle("is-appendix", nextApp);
                    if (nextApp) {
                        heading.classList.remove("selected");
                    }
                    syncVisualState();
                    closeAllMenus();
                    this.setDirty(true);
                });

                const isPreselectedHidden = !!PRE_SELECTED_TITLES[item.title] && !item.isAppendix;
                const isAppendixActive = !!item.isAppendix || (this.appendixSecs && Object.prototype.hasOwnProperty.call(this.appendixSecs, item.secId || item.id));

                if (isPreselectedHidden || item.checked) {
                    heading.classList.add("selected");
                    if (isPreselectedHidden && !item.checked) {
                        this.setDirty(true);
                        const disclaimer = this.wizard.querySelector('.auto-select-disclaimer');
                        if (disclaimer) disclaimer.style.display = 'block';
                    }
                } else if (isAppendixActive) {
                    heading.classList.add("is-appendix");
                }

                syncVisualState();

                heading.appendChild(menuWrap);
                heading.appendChild(titleSpan);
                heading.appendChild(appTag);
            } else {
                heading.appendChild(titleSpan);
            }

            container.appendChild(heading);
        });

        return container;
    }


    _extractFiguresAndTablesFromJATS() {

        const items = [];

        // Espacio de nombres para xlink
        const xlinkNamespace = "http://www.w3.org/1999/xlink";

        const directChildren = (el, tagName) =>
            Array.from(el.children || []).filter(c => c.tagName && c.tagName.toLowerCase() === tagName);

        const getDirectTitle = (el) => {
            const caption = directChildren(el, "caption")[0];
            if (caption) {
                const titleEl = directChildren(caption, "title")[0];
                if (titleEl && titleEl.textContent.trim() !== "") {
                    return titleEl.textContent.trim();
                }
            }
            const directTitle = directChildren(el, "title")[0];
            return directTitle && directTitle.textContent.trim() !== "" ? directTitle.textContent.trim() : null;
        };

        const getDirectFigNote = (figEl) => {
            const caption = directChildren(figEl, "caption")[0];
            if (!caption) return null;
            const ps = directChildren(caption, "p")
                .map(p => p.textContent.trim())
                .filter(Boolean);
            return ps.length > 0 ? ps.join("\n") : null;
        };

        const getDirectTableNote = (wrapEl) => {
            const foot = directChildren(wrapEl, "table-wrap-foot")[0];
            if (!foot) return null;
            const ps = directChildren(foot, "p")
                .map(p => p.textContent.trim())
                .filter(Boolean);
            return ps.length > 0 ? ps.join("\n") : null;
        };

        const getDirectAttrib = (el) => {
            const attribs = directChildren(el, "attrib")
                .map(a => a.textContent.trim())
                .filter(Boolean);
            return attribs.length > 0 ? attribs.join("\n") : null;
        };

        const serializeXml = (node) => {
            if (!node) return null;
            if (typeof XMLSerializer !== "undefined") {
                return new XMLSerializer().serializeToString(node).trim();
            }
            return node.outerHTML ? node.outerHTML.trim() : null;
        };

        const extractPanelFromTable = (tableEl) => {
            const clone = tableEl.cloneNode(true);
            let panelTitle = null;
            const panelRow = clone.querySelector('tr[content-type="panel-title"]');
            if (panelRow) {
                panelTitle = panelRow.textContent.trim() || null;
                if (panelRow.parentNode) {
                    panelRow.parentNode.removeChild(panelRow);
                }
            }
            return {
                title: panelTitle,
                html: serializeXml(clone)
            };
        };

        // Extraer figuras
        const figures = this.xml.querySelectorAll("fig");
        figures.forEach(figure => {
            const id = figure.getAttribute("id") || null;
            const title = getDirectTitle(figure);
            const note = getDirectFigNote(figure);
            const attrib = getDirectAttrib(figure);

            // Intentar extraer xlink:href del elemento <fig> o su <graphic> interno
            const graphic = figure.querySelector("graphic");
            let href = graphic
                ? graphic.getAttributeNS(xlinkNamespace, "href")
                : figure.getAttributeNS(xlinkNamespace, "href");
            items.push({
                type: "figure",
                id: id,
                title: title,
                note: note,
                attrib: attrib,
                href: href ? href.trim() : null
            });
        });

        // Extraer tablas y grupos de tablas (en orden de aparición en el documento)
        const tableNodes = this.xml.querySelectorAll("table-wrap-group, table-wrap");
        tableNodes.forEach(node => {
            const tag = node.tagName.toLowerCase();

            if (tag === "table-wrap-group") {
                const id = node.getAttribute("id") || null;
                const title = getDirectTitle(node);
                const childWraps = directChildren(node, "table-wrap");
                const lastChild = childWraps.length > 0 ? childWraps[childWraps.length - 1] : null;
                const note = getDirectTableNote(node) || (lastChild ? getDirectTableNote(lastChild) : null);
                const attrib = getDirectAttrib(node) || (lastChild ? getDirectAttrib(lastChild) : null);
                const panels = childWraps.map(child => {
                    const childLabel = directChildren(child, "label")[0]?.textContent.trim() || null;
                    const childTitle = getDirectTitle(child);
                    const fullPanelTitle = childLabel && childTitle
                        ? `${childLabel}. ${childTitle}`
                        : (childTitle || childLabel || null);
                    const childTable = directChildren(child, "table")[0];
                    return {
                        id: child.getAttribute("id") || null,
                        title: fullPanelTitle,
                        html: serializeXml(childTable)
                    };
                });

                items.push({
                    type: "table-group",
                    groupMode: "table-wrap-group",
                    id: id,
                    title: title,
                    note: note,
                    attrib: attrib,
                    panels: panels
                });
                return;
            }

            // Omitir <table-wrap> hijos de <table-wrap-group> (ya representados dentro de su grupo)
            if (node.parentElement && node.parentElement.tagName.toLowerCase() === "table-wrap-group") {
                return;
            }

            const id = node.getAttribute("id") || null;
            const title = getDirectTitle(node);
            const note = getDirectTableNote(node);
            const attrib = getDirectAttrib(node);
            const directTables = directChildren(node, "table");

            if (directTables.length > 1) {
                // Modo SciELO: <table-wrap> único con múltiples <table>
                const panels = directTables.map(extractPanelFromTable);
                items.push({
                    type: "table-group",
                    groupMode: "table-wrap",
                    id: id,
                    title: title,
                    note: note,
                    attrib: attrib,
                    panels: panels
                });
            } else {
                const tableContent = directTables[0] || node.querySelector("table");
                const html = tableContent ? tableContent.outerHTML.trim() : null;
                items.push({
                    type: "table",
                    id: id,
                    title: title,
                    note: note,
                    attrib: attrib,
                    html: html
                });
            }
        });

        return items;
    }
    _createCarouselHTML(items) {
        if (!Array.isArray(items)) {
            throw new Error("El parámetro debe ser un array.");
        }

        const i18n = window.WIZARD_I18N || {};
        const container = document.createElement("div"); // Contenedor principal

        const figureItems = items.filter(item => item.type === "figure");
        const tableItems = items.filter(item => item.type === "table" || item.type === "table-group");

        const renderCard = (item, sectionIndex, isFirstOverall) => {
            const carouselItem = document.createElement("div");
            if (isFirstOverall) {
                carouselItem.classList.add("active");
            }

            const card = document.createElement("div");
            card.classList.add("card");
            if (item.type === "table-group") {
                card.classList.add("table-group-card");
            }
            card.dataset.id = item.id;

            const cardHeader = document.createElement("div");
            cardHeader.classList.add("card-header", "py-1", "px-2");
            cardHeader.style.display = "flex";
            cardHeader.style.justifyContent = "space-between";
            cardHeader.style.alignItems = "center";

            // Cabecera localizada con cardinalidad estrictamente numérica ("Figura N" / "Tabla N")
            const headerLabelContainer = document.createElement("div");
            headerLabelContainer.classList.add("d-flex", "align-items-center", "gap-2");

            const itemKindLabel = item.type === "figure"
                ? (i18n.figureLabel || "Figura")
                : (i18n.tableLabel || "Tabla");

            const headerLabelStrong = document.createElement("strong");
            headerLabelStrong.textContent = `${itemKindLabel} ${sectionIndex + 1}`;
            headerLabelContainer.appendChild(headerLabelStrong);

            if (item.type === "table-group") {
                const groupBadge = document.createElement("span");
                groupBadge.classList.add("badge", "bg-info", "text-dark");
                const groupLabel = i18n.tableGroup || "Grupo de tablas";
                const panelCount = Array.isArray(item.panels) ? item.panels.length : 0;
                groupBadge.textContent = `${groupLabel} (${panelCount})`;
                headerLabelContainer.appendChild(groupBadge);
            }

            cardHeader.appendChild(headerLabelContainer);

            if (!item.title) {
                cardHeader.classList.add("unknown-title");
            }

            const actionsGroup = document.createElement("div");
            actionsGroup.classList.add("d-flex", "align-items-center", "gap-1");

            if (item.type === "table-group" && item.id) {
                const ungroupBtn = document.createElement("button");
                ungroupBtn.type = "button";
                ungroupBtn.classList.add("btn", "btn-sm", "btn-outline-warning", "ungroup-table-btn");
                const ungroupLabel = i18n.ungroup || "Desagrupar";
                ungroupBtn.innerHTML = `<i class="fa-solid fa-object-ungroup"></i> ${ungroupLabel}`;
                ungroupBtn.addEventListener('click', async (e) => {
                    e.preventDefault();
                    if (!Array.isArray(this.ungroupedTableGroups)) {
                        this.ungroupedTableGroups = [];
                    }
                    if (!this.ungroupedTableGroups.includes(item.id)) {
                        this.ungroupedTableGroups.push(item.id);
                    }
                    await this.reconvertDocument();
                });
                actionsGroup.appendChild(ungroupBtn);
            }

            const toggleBtn = document.createElement("button");
            toggleBtn.classList.add("btn", "btn-sm");
            // Determine initial state from this.hiddenFiguresTables
            const isHidden = this.hiddenFiguresTables && this.hiddenFiguresTables[item.id];

            const updateToggleBtn = () => {
                if (card.classList.contains("item-hidden")) {
                    toggleBtn.innerHTML = '<i class="fa-solid fa-eye-slash"></i> Oculto';
                    toggleBtn.classList.remove("btn-outline-secondary");
                    toggleBtn.classList.add("btn-danger");
                } else {
                    toggleBtn.innerHTML = '<i class="fa-solid fa-eye"></i> Visible';
                    toggleBtn.classList.remove("btn-danger");
                    toggleBtn.classList.add("btn-outline-secondary");
                }
            };

            if (isHidden) {
                card.classList.add("item-hidden");
                card.style.opacity = "0.5";
            }
            updateToggleBtn();

            toggleBtn.addEventListener('click', (e) => {
                e.preventDefault();
                card.classList.toggle("item-hidden");
                if (card.classList.contains("item-hidden")) {
                    card.style.opacity = "0.5";
                } else {
                    card.style.opacity = "1";
                }
                updateToggleBtn();
                this.setDirty(true);
                this._updateFiguresCounter();
            });

            actionsGroup.appendChild(toggleBtn);
            cardHeader.appendChild(actionsGroup);
            card.appendChild(cardHeader);

            if (item.type === "figure") {
                const img = document.createElement("img");
                img.classList.add("card-img-top");
                img.src = this.imagePath + (item.href || "#"); // Usar "#" si no hay `href`
                img.alt = item.title || (i18n.untitled || "Sin título");
                card.appendChild(img);
            } else if (item.type === "table") {
                const table = document.createElement("table");
                table.classList.add("table");
                table.innerHTML = item.html || "<tr><td>Tabla vacía</td></tr>"; // Usar `item.html` si existe
                card.appendChild(table);
            } else if (item.type === "table-group") {
                const groupBody = document.createElement("div");
                groupBody.classList.add("wizard-table-group-body", "p-2");
                (item.panels || []).forEach(panel => {
                    const panelWrapper = document.createElement("div");
                    panelWrapper.classList.add("wizard-table-panel", "mb-2");
                    if (panel.title) {
                        const panelTitleEl = document.createElement("p");
                        panelTitleEl.classList.add("wizard-table-panel-title");
                        panelTitleEl.textContent = panel.title;
                        panelWrapper.appendChild(panelTitleEl);
                    }
                    if (panel.html) {
                        const tmp = document.createElement("div");
                        tmp.innerHTML = panel.html;
                        const renderedTable = tmp.querySelector("table");
                        if (renderedTable) {
                            renderedTable.classList.add("table", "table-sm", "mb-0");
                            panelWrapper.appendChild(renderedTable);
                        } else {
                            const fallbackTable = document.createElement("table");
                            fallbackTable.classList.add("table", "table-sm", "mb-0");
                            fallbackTable.innerHTML = panel.html;
                            panelWrapper.appendChild(fallbackTable);
                        }
                    } else {
                        const emptyTable = document.createElement("table");
                        emptyTable.classList.add("table", "table-sm", "mb-0");
                        emptyTable.innerHTML = "<tr><td>Tabla vacía</td></tr>";
                        panelWrapper.appendChild(emptyTable);
                    }
                    groupBody.appendChild(panelWrapper);
                });
                card.appendChild(groupBody);
            }

            // Pie de tarjeta con Título editable (siempre) + Nota y Fuente (solo cuando existan)
            const metaFooter = document.createElement("div");
            metaFooter.classList.add("card-footer", "figure-meta-footer", "py-1", "px-2");

            const titleRow = document.createElement("div");
            titleRow.classList.add("figure-meta-row");

            const titleLabel = document.createElement("strong");
            titleLabel.classList.add("figure-meta-label", "me-1");
            titleLabel.textContent = `${i18n.titleLabel || "Título"}:`;
            titleRow.appendChild(titleLabel);

            const titleSpan = document.createElement("span");
            titleSpan.textContent = item.title || i18n.untitled || "Sin título";
            titleSpan.setAttribute("contenteditable", "true");
            titleSpan.setAttribute("data-original-title", item.title || "");
            titleSpan.classList.add("figure-title-editable");
            if (!item.title) {
                titleSpan.classList.add("text-muted", "fst-italic");
            }
            titleSpan.addEventListener('input', () => {
                this.setDirty(true);
                const newTitle = titleSpan.textContent.trim();
                const originalTitle = titleSpan.getAttribute('data-original-title');
                const untitledText = i18n.untitled || "Sin título";
                if (newTitle && newTitle !== untitledText) {
                    cardHeader.classList.remove("unknown-title");
                    titleSpan.classList.remove("text-muted", "fst-italic");
                } else if (!originalTitle || originalTitle === untitledText) {
                    cardHeader.classList.add("unknown-title");
                }
                this._updateFiguresCounter();
            });
            titleRow.appendChild(titleSpan);
            metaFooter.appendChild(titleRow);

            if (item.note) {
                const noteRow = document.createElement("div");
                noteRow.classList.add("figure-meta-row");

                const noteLabel = document.createElement("strong");
                noteLabel.classList.add("figure-meta-label", "me-1");
                noteLabel.textContent = `${i18n.noteLabel || "Nota"}:`;
                noteRow.appendChild(noteLabel);

                const noteSpan = document.createElement("span");
                noteSpan.textContent = item.note;
                noteSpan.setAttribute("contenteditable", "true");
                noteSpan.setAttribute("data-original-note", item.note);
                noteSpan.classList.add("figure-note-editable");
                noteSpan.addEventListener('input', () => {
                    this.setDirty(true);
                });
                noteRow.appendChild(noteSpan);
                metaFooter.appendChild(noteRow);
            }

            if (item.attrib) {
                const attribRow = document.createElement("div");
                attribRow.classList.add("figure-meta-row");

                const attribLabel = document.createElement("strong");
                attribLabel.classList.add("figure-meta-label", "me-1");
                attribLabel.textContent = `${i18n.attribLabel || "Fuente"}:`;
                attribRow.appendChild(attribLabel);

                const attribSpan = document.createElement("span");
                attribSpan.textContent = item.attrib;
                attribSpan.setAttribute("contenteditable", "true");
                attribSpan.setAttribute("data-original-attrib", item.attrib);
                attribSpan.classList.add("figure-attrib-editable");
                attribSpan.addEventListener('input', () => {
                    this.setDirty(true);
                });
                attribRow.appendChild(attribSpan);
                metaFooter.appendChild(attribRow);
            }

            card.appendChild(metaFooter);

            carouselItem.appendChild(card);
            return carouselItem;
        };

        let firstRendered = false;

        if (figureItems.length > 0) {
            const figSection = document.createElement("div");
            figSection.classList.add("figures-tables-section", "figures-section", "mb-4");

            const figHeading = document.createElement("h6");
            figHeading.classList.add("figures-tables-section-heading");
            figHeading.textContent = `${i18n.figuresSection || "Figuras"} (${figureItems.length})`;
            figSection.appendChild(figHeading);

            figureItems.forEach((item, idx) => {
                figSection.appendChild(renderCard(item, idx, !firstRendered));
                firstRendered = true;
            });

            container.appendChild(figSection);
        }

        if (tableItems.length > 0) {
            const tblSection = document.createElement("div");
            tblSection.classList.add("figures-tables-section", "tables-section", "mb-4");

            const tblHeading = document.createElement("h6");
            tblHeading.classList.add("figures-tables-section-heading");
            tblHeading.textContent = `${i18n.tablesSection || "Tablas"} (${tableItems.length})`;
            tblSection.appendChild(tblHeading);

            tableItems.forEach((item, idx) => {
                tblSection.appendChild(renderCard(item, idx, !firstRendered));
                firstRendered = true;
            });

            container.appendChild(tblSection);
        }

        return container; // Devolver el DOM container en vez de innerHTML
    }
    _generateReferenceForms(data) {

        let validFields = [
            'accessed', 'collection-title', 'container-title', 'DOI', 'edition',
            'genre', 'ISBN', 'issued', 'issue', 'language', 'note', 'page', 'publisher',
            'publisher-place', 'title', 'type', 'URL', 'volume',
        ];
        const container = document.createElement("div"); // Contenedor para todas las tarjetas

        data.forEach((item, index) => {
            // Crear el contenedor de la tarjeta
            const card = document.createElement("div");
            card.className = "card mb-3 reference-card";
            card.id = `reference-card-${index}`; // Asignar un ID único a cada tarjeta
            card.setAttribute('data-index', index);

            // Crear el cuerpo de la tarjeta
            const cardBody = document.createElement("div");
            cardBody.className = "card-body";

            // --- Header (title + dropdown) ---
            const headerDiv = document.createElement("div");
            headerDiv.className = "d-flex justify-content-between align-items-start";

            // Título de la tarjeta
            const cardTitle = document.createElement("h6");
            cardTitle.className = "card-title mb-0";
            cardTitle.textContent = item.note || `Referencia ${index + 1}`;

            // Dropdown (Bootstrap) a la derecha del título
            const dropdownWrapper = document.createElement("div");
            dropdownWrapper.className = "btn-group";

            const dropdownBtn = document.createElement("button");
            dropdownBtn.className = "btn btn-sm btn-outline-secondary dropdown-toggle";
            dropdownBtn.type = "button";
            // atributo para Bootstrap 5
            dropdownBtn.setAttribute("data-bs-toggle", "dropdown");
            dropdownBtn.setAttribute("aria-expanded", "false");
            dropdownBtn.innerHTML = "⋮";

            const dropdownMenu = document.createElement("ul");
            dropdownMenu.className = "dropdown-menu dropdown-menu-end";

            const liAddAbove = document.createElement("li");
            const addAboveLink = document.createElement("button");
            addAboveLink.className = "dropdown-item";
            addAboveLink.type = "button";
            addAboveLink.textContent = `⊕ ${window.WIZARD_I18N.insertBefore}`;
            liAddAbove.appendChild(addAboveLink);

            const liAddBelow = document.createElement("li");
            const addBelowLink = document.createElement("button");
            addBelowLink.className = "dropdown-item";
            addBelowLink.type = "button";
            addBelowLink.textContent = `⊕ ${window.WIZARD_I18N.insertAfter}`;
            liAddBelow.appendChild(addBelowLink);

            const liDelete = document.createElement("li");
            const deleteLink = document.createElement("button");
            deleteLink.className = "dropdown-item text-danger";
            deleteLink.type = "button";
            deleteLink.textContent = `🗑️ ${window.WIZARD_I18N.deleteReference}`;
            liDelete.appendChild(deleteLink);

            dropdownMenu.appendChild(liAddAbove);
            dropdownMenu.appendChild(liAddBelow);
            dropdownMenu.appendChild(document.createElement("li").appendChild(document.createElement("hr"))); // separador visual (no obligatorio)
            // Nota: algunos navegadores/BS requieren <li><hr class="dropdown-divider"></li>, pero lo dejamos simple.
            // Mejor usar la clase si lo prefieres:
            // const divider = document.createElement("li"); const hr = document.createElement("hr"); hr.className = "dropdown-divider"; divider.appendChild(hr); dropdownMenu.appendChild(divider);

            dropdownMenu.appendChild(liDelete);

            dropdownWrapper.appendChild(dropdownBtn);
            dropdownWrapper.appendChild(dropdownMenu);

            // Añadir título y dropdown al header
            headerDiv.appendChild(cardTitle);
            headerDiv.appendChild(dropdownWrapper);

            // --- Handlers del dropdown ---
            // Añadir referencia arriba
            addAboveLink.addEventListener("click", (e) => {
                e.preventDefault();
                const cardEl = card; // card actual
                const idx = parseInt(cardEl.getAttribute('data-index'), 10);
                if (!this.csl) this.csl = [];
                // Crear referencia vacía por defecto (puedes personalizar la estructura)
                const newRef = { author: [{}], _modified: true };
                this.csl.splice(idx, 0, newRef); // insertar antes
                this.setDirty(true);
                // Re-renderizar el contenedor por simplicidad (mantener índices coherentes)
                const parent = container.parentNode;
                if (parent) {
                    const newContainer = this._generateReferenceForms(this.csl);
                    parent.replaceChild(newContainer, container);
                }
            });

            // Añadir referencia abajo
            addBelowLink.addEventListener("click", (e) => {
                e.preventDefault();
                const cardEl = card;
                const idx = parseInt(cardEl.getAttribute('data-index'), 10);
                if (!this.csl) this.csl = [];
                const newRef = { author: [{}], _modified: true };
                this.csl.splice(idx + 1, 0, newRef); // insertar después
                this.setDirty(true);
                const parent = container.parentNode;
                if (parent) {
                    const newContainer = this._generateReferenceForms(this.csl);
                    parent.replaceChild(newContainer, container);
                }
            });

            // Eliminar referencia
            deleteLink.addEventListener("click", (e) => {
                e.preventDefault();
                const cardEl = card;
                const idx = parseInt(cardEl.getAttribute('data-index'), 10);
                if (!this.csl) this.csl = [];
                // Confirmación simple (opcional)
                //if (!confirm(window.WIZARD_I18N.deleteRef.replace('${idx + 1}', idx + 1))) return;
                this.csl.splice(idx, 1);
                this.setDirty(true);
                const parent = container.parentNode;
                if (parent) {
                    const newContainer = this._generateReferenceForms(this.csl);
                    parent.replaceChild(newContainer, container);
                }
            });

            // Crear el formulario
            const form = document.createElement("form");
            form.id = `reference${index}`;
            if (!item.author || !Array.isArray(item.author) || item.author.length === 0) {
                // Si no hay autores, añadir un autor vacío por defecto
                item.author = [{}];
            }
            // Manejar autores (multivaluado)
            if (item.author && Array.isArray(item.author)) {
                item.author.forEach((author, i) => {
                    const authorRow = document.createElement("div");
                    authorRow.className = "author-row";
                    authorRow.setAttribute('data-index', i); // Añadir data-index para referencia

                    const label = document.createElement("label");
                    label.textContent = `Autor ${i + 1}`;

                    const familyInput = document.createElement("input");
                    familyInput.type = "text";
                    familyInput.name = `family${i + 1}`;
                    familyInput.value = author.family || "";
                    familyInput.onkeyup = () => {
                        const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                        if (!this.csl[index]) {
                            this.csl[index] = {}; // Asegurarse de que el objeto exista
                        }
                        if (!this.csl[index].author) {
                            this.csl[index].author = []; // Asegurarse de que el array exista
                        }
                        if (!this.csl[index].author[i]) {
                            this.csl[index].author[i] = {}; // Asegurarse de que el objeto autor exista
                        }
                        this.csl[index].author[i].family = familyInput.value; // Actualizar el atributo family
                        this.csl[index]._modified = true;
                        this.setDirty(true);
                        console.log(index, i, 'family', familyInput.value);
                    }

                    const givenInput = document.createElement("input");
                    givenInput.type = "text";
                    givenInput.name = `given${i + 1}`;
                    givenInput.value = author.given || "";
                    givenInput.onkeyup = () => {
                        const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                        if (!this.csl[index]) {
                            this.csl[index] = {}; // Asegurarse de que el objeto exista
                        }
                        if (!this.csl[index].author) {
                            this.csl[index].author = []; // Asegurarse de que el array exista
                        }
                        if (!this.csl[index].author[i]) {
                            this.csl[index].author[i] = {}; // Asegurarse de que el objeto autor exista
                        }
                        this.csl[index].author[i].given = givenInput.value; // Actualizar el atributo given
                        this.csl[index]._modified = true;
                        this.setDirty(true);
                        console.log(index, i, 'given', givenInput.value);
                    }

                    // Botón de eliminar (basura)
                    const deleteBtn = document.createElement("button");
                    deleteBtn.type = "button";
                    deleteBtn.className = "btn delete ms-2";
                    deleteBtn.innerHTML = '🆇';
                    deleteBtn.onclick = () => {
                        const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                        const authorIndex = parseInt(authorRow.getAttribute('data-index'));
                        if (this.csl[index] && this.csl[index].author && this.csl[index].author[authorIndex]) {
                            this.csl[index].author.splice(authorIndex, 1); // Eliminar el autor del objeto csl
                            this.csl[index]._modified = true;
                            this.setDirty(true);
                        }
                        authorRow.remove(); // Eliminar el autor
                    }

                    authorRow.appendChild(label);
                    authorRow.appendChild(familyInput);
                    authorRow.appendChild(givenInput);
                    authorRow.appendChild(deleteBtn);
                    form.appendChild(authorRow);
                });
            }

            // Botón "Añadir autor"
            const addAuthorBtn = document.createElement("button");
            addAuthorBtn.type = "button";
            addAuthorBtn.className = "btn add-button mt-2";
            addAuthorBtn.textContent = `⊕ ${window.WIZARD_I18N.addAuthor}`;
            addAuthorBtn.onclick = () => {
                const newAuthorRow = document.createElement("div");
                newAuthorRow.className = "author-row";
                newAuthorRow.setAttribute("data-index", form.querySelectorAll('.author-row').length);
                let nextId = form.querySelectorAll('.author-row').length + 1
                const label = document.createElement("label");
                label.textContent = `Autor ${nextId}`;

                const familyInput = document.createElement("input");
                familyInput.type = "text";
                familyInput.name = `family${nextId}`;
                familyInput.onkeyup = () => {
                    const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                    if (!this.csl[index]) {
                        this.csl[index] = {}; // Asegurarse de que el objeto exista
                    }
                    if (!this.csl[index].author) {
                        this.csl[index].author = []; // Asegurarse de que el array exista
                    }
                    if (!this.csl[index].author[nextId - 1]) {
                        this.csl[index].author[nextId - 1] = {}; // Asegurarse de que el objeto autor exista
                    }
                    this.csl[index].author[nextId - 1].family = familyInput.value; // Actualizar el atributo family
                    this.csl[index]._modified = true;
                    this.setDirty(true);
                    console.log(index, nextId - 1, 'family', familyInput.value);
                }

                const givenInput = document.createElement("input");
                givenInput.type = "text";
                givenInput.name = `given${nextId}`;
                givenInput.onkeyup = () => {
                    const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                    if (!this.csl[index]) {
                        this.csl[index] = {}; // Asegurarse de que el objeto exista
                    }
                    if (!this.csl[index].author) {
                        this.csl[index].author = []; // Asegurarse de que el array exista
                    }
                    if (!this.csl[index].author[nextId - 1]) {
                        this.csl[index].author[nextId - 1] = {}; // Asegurarse de que el objeto autor exista
                    }
                    this.csl[index].author[nextId - 1].given = givenInput.value; // Actualizar el atributo given
                    this.csl[index]._modified = true;
                    this.setDirty(true);
                    console.log(index, nextId - 1, 'given', givenInput.value);
                }

                // Botón de eliminar (basura)
                const deleteBtn = document.createElement("button");
                deleteBtn.type = "button";
                deleteBtn.className = "btn delete ms-2";
                deleteBtn.innerHTML = '🆇';
                deleteBtn.onclick = () => {
                    const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                    const authorIndex = parseInt(newAuthorRow.getAttribute('data-index'));
                    if (this.csl[index] && this.csl[index].author && this.csl[index].author[authorIndex]) {

                        this.csl[index].author.splice(authorIndex, 1); // Eliminar el autor del objeto csl
                        this.csl[index]._modified = true;
                        this.setDirty(true);

                    }
                    newAuthorRow.remove(); // Eliminar el autor
                }

                newAuthorRow.appendChild(label);
                newAuthorRow.appendChild(familyInput);
                newAuthorRow.appendChild(givenInput);
                newAuthorRow.appendChild(deleteBtn);

                // Insertar la nueva fila justo antes del botón "Añadir autor"
                form.insertBefore(newAuthorRow, addAuthorBtn);
                const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                if (!this.csl[index]) {
                    this.csl[index] = {}; // Asegurarse de que el objeto exista
                }
                if (!this.csl[index].author) {
                    this.csl[index].author = []; // Asegurarse de que el array exista
                }
                this.csl[index].author.push({ family: "", given: "" }); // Añadir un nuevo autor vacío
                this.csl[index]._modified = true;
                this.setDirty(true);
                console.log(index, window.WIZARD_I18N.newAuthorAdded);
            };

            // Añadir el botón para agregar autores
            if (item.author && Array.isArray(item.author)) {
                form.appendChild(addAuthorBtn);
            }

            // Manejar editores (multivaluado)
            if (item.editor && Array.isArray(item.editor)) {
                item.editor.forEach((editor, i) => {
                    const editorRow = document.createElement("div");
                    editorRow.className = "editor-row author-row";
                    editorRow.setAttribute('data-index', i); // Añadir data-index para referencia

                    const label = document.createElement("label");
                    label.textContent = `Editor ${i + 1}`;

                    const familyInput = document.createElement("input");
                    familyInput.type = "text";
                    familyInput.name = `editor_family${i + 1}`;
                    familyInput.value = editor.family || "";
                    familyInput.onkeyup = () => {
                        const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                        if (!this.csl[index]) {
                            this.csl[index] = {}; 
                        }
                        if (!this.csl[index].editor) {
                            this.csl[index].editor = []; 
                        }
                        if (!this.csl[index].editor[i]) {
                            this.csl[index].editor[i] = {}; 
                        }
                        this.csl[index].editor[i].family = familyInput.value; 
                        this.csl[index]._modified = true;
                        this.setDirty(true);
                    }

                    const givenInput = document.createElement("input");
                    givenInput.type = "text";
                    givenInput.name = `editor_given${i + 1}`;
                    givenInput.value = editor.given || "";
                    givenInput.onkeyup = () => {
                        const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                        if (!this.csl[index]) {
                            this.csl[index] = {}; 
                        }
                        if (!this.csl[index].editor) {
                            this.csl[index].editor = []; 
                        }
                        if (!this.csl[index].editor[i]) {
                            this.csl[index].editor[i] = {}; 
                        }
                        this.csl[index].editor[i].given = givenInput.value; 
                        this.csl[index]._modified = true;
                        this.setDirty(true);
                    }

                    const deleteBtn = document.createElement("button");
                    deleteBtn.type = "button";
                    deleteBtn.className = "btn delete ms-2";
                    deleteBtn.innerHTML = '🆇';
                    deleteBtn.onclick = () => {
                        const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                        const editorIndex = parseInt(editorRow.getAttribute('data-index'));
                        if (this.csl[index] && this.csl[index].editor && this.csl[index].editor[editorIndex]) {
                            this.csl[index].editor.splice(editorIndex, 1); 
                            this.csl[index]._modified = true;
                            this.setDirty(true);
                        }
                        editorRow.remove(); 
                    }

                    editorRow.appendChild(label);
                    editorRow.appendChild(familyInput);
                    editorRow.appendChild(givenInput);
                    editorRow.appendChild(deleteBtn);
                    form.appendChild(editorRow);
                });
            } else if (item.editor && typeof item.editor === "string") {
                // Conversión de editor string a array para homogeneizar
                item.editor = [{family: item.editor, given: ""}];
                const editorRow = document.createElement("div");
                editorRow.className = "editor-row author-row";
                editorRow.setAttribute('data-index', 0);
                const label = document.createElement("label");
                label.textContent = `Editor 1`;
                const familyInput = document.createElement("input");
                familyInput.type = "text";
                familyInput.name = `editor_family1`;
                familyInput.value = item.editor[0].family;
                familyInput.onkeyup = () => {
                    const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                    if (!this.csl[index]) this.csl[index] = {};
                    if (!this.csl[index].editor) this.csl[index].editor = [];
                    if (!this.csl[index].editor[0]) this.csl[index].editor[0] = {};
                    this.csl[index].editor[0].family = familyInput.value;
                    this.csl[index]._modified = true;
                    this.setDirty(true);
                }
                const givenInput = document.createElement("input");
                givenInput.type = "text";
                givenInput.name = `editor_given1`;
                givenInput.value = "";
                givenInput.onkeyup = () => {
                    const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                    if (!this.csl[index]) this.csl[index] = {};
                    if (!this.csl[index].editor) this.csl[index].editor = [];
                    if (!this.csl[index].editor[0]) this.csl[index].editor[0] = {};
                    this.csl[index].editor[0].given = givenInput.value;
                    this.csl[index]._modified = true;
                    this.setDirty(true);
                }
                const deleteBtn = document.createElement("button");
                deleteBtn.type = "button";
                deleteBtn.className = "btn delete ms-2";
                deleteBtn.innerHTML = '🆇';
                deleteBtn.onclick = () => {
                    const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                    if (this.csl[index] && this.csl[index].editor && this.csl[index].editor[0]) {
                        this.csl[index].editor.splice(0, 1);
                        this.csl[index]._modified = true;
                        this.setDirty(true);
                    }
                    editorRow.remove();
                }
                editorRow.appendChild(label);
                editorRow.appendChild(familyInput);
                editorRow.appendChild(givenInput);
                editorRow.appendChild(deleteBtn);
                form.appendChild(editorRow);
            }

            // Botón "Añadir editor"
            const addEditorBtn = document.createElement("button");
            addEditorBtn.type = "button";
            addEditorBtn.className = "btn add-button mt-2";
            addEditorBtn.textContent = `⊕ ${window.WIZARD_I18N.addEditor || "Añadir editor"}`;
            addEditorBtn.onclick = () => {
                const newEditorRow = document.createElement("div");
                newEditorRow.className = "editor-row author-row";
                newEditorRow.setAttribute("data-index", form.querySelectorAll('.editor-row').length);
                let nextId = form.querySelectorAll('.editor-row').length + 1
                const label = document.createElement("label");
                label.textContent = `Editor ${nextId}`;

                const familyInput = document.createElement("input");
                familyInput.type = "text";
                familyInput.name = `editor_family${nextId}`;
                familyInput.onkeyup = () => {
                    const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                    if (!this.csl[index]) {
                        this.csl[index] = {}; 
                    }
                    if (!this.csl[index].editor) {
                        this.csl[index].editor = []; 
                    }
                    if (!this.csl[index].editor[nextId - 1]) {
                        this.csl[index].editor[nextId - 1] = {}; 
                    }
                    this.csl[index].editor[nextId - 1].family = familyInput.value; 
                    this.csl[index]._modified = true;
                    this.setDirty(true);
                }

                const givenInput = document.createElement("input");
                givenInput.type = "text";
                givenInput.name = `editor_given${nextId}`;
                givenInput.onkeyup = () => {
                    const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                    if (!this.csl[index]) {
                        this.csl[index] = {}; 
                    }
                    if (!this.csl[index].editor) {
                        this.csl[index].editor = []; 
                    }
                    if (!this.csl[index].editor[nextId - 1]) {
                        this.csl[index].editor[nextId - 1] = {}; 
                    }
                    this.csl[index].editor[nextId - 1].given = givenInput.value; 
                    this.csl[index]._modified = true;
                    this.setDirty(true);
                }

                const deleteBtn = document.createElement("button");
                deleteBtn.type = "button";
                deleteBtn.className = "btn delete ms-2";
                deleteBtn.innerHTML = '🆇';
                deleteBtn.onclick = () => {
                    const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                    const editorIndex = parseInt(newEditorRow.getAttribute('data-index'));
                    if (this.csl[index] && this.csl[index].editor && this.csl[index].editor[editorIndex]) {
                        this.csl[index].editor.splice(editorIndex, 1); 
                        this.csl[index]._modified = true;
                        this.setDirty(true);
                    }
                    newEditorRow.remove(); 
                }

                newEditorRow.appendChild(label);
                newEditorRow.appendChild(familyInput);
                newEditorRow.appendChild(givenInput);
                newEditorRow.appendChild(deleteBtn);

                form.insertBefore(newEditorRow, addEditorBtn);
                const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                if (!this.csl[index]) {
                    this.csl[index] = {}; 
                }
                if (!this.csl[index].editor) {
                    this.csl[index].editor = []; 
                }
                this.csl[index].editor.push({ family: "", given: "" }); 
                this.csl[index]._modified = true;
                this.setDirty(true);
            };

            // Mostrar siempre el botón añadir editor
            form.appendChild(addEditorBtn);

            // Manejar el resto de atributos
            Object.keys(item).forEach(attr => {
                if (attr !== "author" && attr !== "editor" && attr !== "citation-number" && !attr.match(/^_/)) { // Omitir citation-number y editor
                    const row = document.createElement("div");
                    row.className = "form-row"; // Clase para el estilo

                    const label = document.createElement("label");
                    label.htmlFor = `${attr}-input`;
                    label.textContent = attr;

                    const input = document.createElement("input");
                    input.type = "text";
                    input.name = attr;
                    input.value = item[attr] || "";
                    input.onkeyup = () => {
                        const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                        if (!this.csl[index]) {
                            this.csl[index] = {}; // Asegurarse de que el objeto exista
                        }
                        this.csl[index][attr] = input.value; // Actualizar el atributo en el
                        this.csl[index]._modified = true;
                        this.setDirty(true);
                        console.log(index, attr, input.value);
                    }

                    // Botón de eliminar (basura)
                    const deleteBtn = document.createElement("button");
                    deleteBtn.type = "button";
                    deleteBtn.className = "btn delete ms-2";
                    deleteBtn.innerHTML = '🆇';
                    deleteBtn.onclick = () => {
                        // Busca el data-index del div padre que contenga clase reference-card
                        const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                        delete (this.csl[index][attr]); // Eliminar el atributo del objeto csl
                        this.csl[index]._modified = true;
                        this.setDirty(true);
                        row.remove(); // Eliminar el campo
                    }

                    row.appendChild(label);
                    row.appendChild(input);
                    row.appendChild(deleteBtn);
                    form.appendChild(row);
                }
            });

            // Botón "Añadir campo"
            const addFieldBtn = document.createElement("button");
            addFieldBtn.type = "button";
            addFieldBtn.className = "btn add-button mt-2";
            addFieldBtn.textContent = `⊕ ${window.WIZARD_I18N.addField}`;
            addFieldBtn.onclick = () => {
                const newFieldRow = document.createElement("div");
                newFieldRow.className = "form-row"; // Clase para el estilo    
                const select = document.createElement("select");
                select.name = "new-field-selector";

                // Agregar todas las opciones del objeto al selector
                let valuesCount = 0;
                validFields.forEach(key => {
                    if (item.hasOwnProperty(key)) return; // Omitir si ya existe
                    const option = document.createElement("option");
                    option.value = key;
                    option.textContent = key;
                    select.appendChild(option);
                    valuesCount++;
                });
                if (valuesCount === 0) {
                    alert(window.WIZARD_I18N.noFieldsToAdd);
                    return;
                }
                const index = parseInt(addFieldBtn.closest('.reference-card').getAttribute('data-index'));
                select.setAttribute('data-old-value', select.value); // Guardar el valor actual como antiguo
                this.csl[index][select.value] = ""; // Asegurarse de que el campo exista en el objeto csl

                const input = document.createElement("input");
                input.type = "text";
                input.name = "new-field";
                input.value = "";
                input.onkeyup = () => {
                    const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                    this.csl[index][select.value] = input.value; // Actualizar el atributo en el objeto csl
                    this.csl[index]._modified = true;
                    this.setDirty(true);
                    console.log(index, select.value, input.value);
                }

                // Botón de eliminar (basura)
                const deleteBtn = document.createElement("button");
                deleteBtn.type = "button";
                deleteBtn.className = "btn delete ms-2";
                deleteBtn.innerHTML = '🆇';
                deleteBtn.onclick = () => newFieldRow.remove(); // Eliminar el campo

                select.onchange = (e) => {
                    //check selector old value
                    const oldValue = select.getAttribute('data-old-value');
                    if (oldValue) {
                        // Si hay un valor anterior, lo borramos del objeto csl
                        const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                        delete (this.csl[index][oldValue]);
                    }
                    select.setAttribute('data-old-value', select.value); // Guardar el nuevo valor como antiguo
                    const index = parseInt(deleteBtn.closest('.reference-card').getAttribute('data-index'));
                    this.csl[index][select.value] = input.value; // Actualizar el atributo en el objeto csl
                    this.csl[index]._modified = true;
                    this.setDirty(true);
                    console.log(index, select.value, input.value);

                }
                newFieldRow.appendChild(select);
                newFieldRow.appendChild(input);
                newFieldRow.appendChild(deleteBtn);

                // Insertar el nuevo campo justo antes del botón "Añadir campo"
                form.insertBefore(newFieldRow, addFieldBtn);
            };

            // Añadir el botón para agregar campos
            form.appendChild(addFieldBtn);
            const cardNumber = document.createElement("p");
            cardNumber.className = "card-number";
            cardNumber.textContent = index + 1;

            // Agregar el header (título + dropdown) y formulario al cuerpo de la tarjeta
            cardBody.appendChild(headerDiv);
            cardBody.appendChild(cardNumber);
            cardBody.appendChild(form);

            // Agregar la tarjeta al contenedor principal
            card.appendChild(cardBody);

            // Agregar la tarjeta al contenedor principal
            container.appendChild(card);
        });
        return container;
    }

    _xmlToHTML(xmlDoc) {
        const me = this;
        const serializer = new XMLSerializer();

        // Helper: copia atributos de un elemento a otro, fusionando 'class' si existe
        function copyAttributes(src, dest) {
            Array.from(src.attributes || []).forEach(attr => {
                if (attr.name === 'class') {
                    const classes = attr.value.split(/\s+/).filter(Boolean);
                    classes.forEach(c => dest.classList.add(c));
                } else {
                    dest.setAttribute(attr.name, attr.value);
                }
            });
        }

        // Helper: detecta si un nodo contiene hijos de tipo "block"
        function hasBlockChildren(node) {
            // lista razonable de elementos de bloque o estructuras de tabla/figura que queremos considerar "block"
            return !!node.querySelector && !!node.querySelector('p,div,table,thead,tbody,tfoot,tr,ul,ol,section,aside,figure,figcaption,blockquote');
        }

        // Convierte un fragmento XML en fragmento HTML (reparseando como 'text/html')
        // y además post-procesa <fn> dentro del fragmento (reemplazándolos por notas aptas para HTML).
        function parseXmlFragmentAsHtml(xmlNode) {
            const xmlString = serializer.serializeToString(xmlNode);
            const parsed = new DOMParser().parseFromString(xmlString, 'text/html');
            const frag = document.createDocumentFragment();
            Array.from(parsed.body.childNodes).forEach(n => frag.appendChild(n));

            // Post-proceso: reemplazar cualquier <fn> dentro del fragment por <span/div class="note"> adecuado.
            // Usamos un contenedor temporal para poder querySelector sobre el fragmento.
            const temp = document.createElement('div');
            temp.appendChild(frag.cloneNode(true));

            const fns = Array.from(temp.querySelectorAll('fn'));
            fns.forEach(fnEl => {
                // decide wrapper block/inline
                const useBlock = hasBlockChildren(fnEl);
                const wrapper = document.createElement(useBlock ? 'div' : 'span');
                wrapper.classList.add('note');

                // copiar atributos (incluido id)
                copyAttributes(fnEl, wrapper);

                // mover hijos (ya parseados en HTML)
                while (fnEl.firstChild) wrapper.appendChild(fnEl.firstChild);

                fnEl.replaceWith(wrapper);
            });

            // devolver un DocumentFragment con el resultado
            const outFrag = document.createDocumentFragment();
            Array.from(temp.childNodes).forEach(n => outFrag.appendChild(n));
            return outFrag;
        }

        // Crea un elemento note a partir de un <fn> que viene del XML (si no ha sido parseado aún)
        function createNoteFromFnNode(fnNode) {
            const useBlock = hasBlockChildren(fnNode);
            const wrapper = document.createElement(useBlock ? 'div' : 'span');
            wrapper.classList.add('note');

            copyAttributes(fnNode, wrapper);

            // procesar hijos recursivamente
            Array.from(fnNode.childNodes).forEach(child => {
                const conv = convertNode(child);
                wrapper.appendChild(conv instanceof DocumentFragment ? conv : conv);
            });

            return wrapper;
        }

        // Convierte un nodo XML (o HTML) en nodos HTML adecuados (puede devolver DocumentFragment o Node)
        function convertNode(node) {
            if (!node) return document.createDocumentFragment();

            // Text node
            if (node.nodeType === Node.TEXT_NODE) {
                return document.createTextNode(node.nodeValue);
            }

            // Comment node (opcional)
            if (node.nodeType === Node.COMMENT_NODE) {
                return document.createComment(node.nodeValue);
            }

            // Si no es elemento, importar como fallback
            if (node.nodeType !== Node.ELEMENT_NODE) {
                return document.importNode(node, true);
            }

            const tag = node.tagName.toLowerCase();

            // <sec>
            if (tag === 'sec') {
                return processSec(node, 1);
            }

            // <fn> -> <span|div class="note">
            if (tag === 'fn') {
                return createNoteFromFnNode(node);
            }

            // <fig> -> <img> (conservar caption como alt si existe)
            if (tag === 'fig') {
                const frag = document.createDocumentFragment();
                const img = document.createElement('img');
                const graphic = node.querySelector('graphic');
                if (graphic) {
                    const href = me.imagePath + (graphic.getAttribute('xlink:href') || graphic.getAttribute('href') || '');
                    img.src = href.trim();
                }
                img.alt = node.querySelector('caption') ? node.querySelector('caption').textContent.trim() : window.WIZARD_I18N.figureNoTitle;
                img.className = 'figure-img';
                frag.appendChild(img);
                return frag;
            }

            // Tablas: si es 'table', 'table-wrap' (JATS) o contiene un <table>, reparseamos como HTML
            const maybeTable = (tag === 'table' || tag === 'table-wrap' || (node.querySelector && node.querySelector('table')));
            if (maybeTable) {
                return parseXmlFragmentAsHtml(node);
            }

            // Por defecto: reparsear como HTML para forzar namespace HTML y evitar elementos "extraños"
            try {
                return parseXmlFragmentAsHtml(node);
            } catch (e) {
                // fallback: importar directamente
                return document.importNode(node, true);
            }
        }

        // Procesa un <sec> recursivamente (transforma title en hN y procesa hijos)
        function processSec(secElement, level) {
            const container = document.createElement('div');

            // Título directo
            const title = secElement.querySelector(':scope > title');
            if (title) {
                const heading = document.createElement(`h${Math.min(level, 6)}`);
                heading.textContent = title.textContent;
                container.appendChild(heading);
            }

            // Procesar todos los hijos (incluso nodos de texto) excepto el title ya procesado
            Array.from(secElement.childNodes).forEach(child => {
                if (child.nodeType === Node.ELEMENT_NODE && child.tagName.toLowerCase() === 'title') return;
                const converted = convertNode(child);
                container.appendChild(converted instanceof DocumentFragment ? converted : converted);
            });

            // Normalizar para unir text nodes adyacentes
            container.normalize();
            return container;
        }

        // --- Main ---
        const htmlContainer = document.createElement('div');
        const body = xmlDoc.querySelector('body');
        if (!body) return htmlContainer;

        Array.from(body.childNodes).forEach(child => {
            if (child.nodeType === Node.ELEMENT_NODE && child.tagName.toLowerCase() === 'sec') {
                htmlContainer.appendChild(processSec(child, 1));
            } else {
                const converted = convertNode(child);
                htmlContainer.appendChild(converted instanceof DocumentFragment ? converted : converted);
            }
        });

        // Also render appendices in <back><app-group><app> so citations inside them can be reviewed
        const apps = xmlDoc.querySelectorAll('back > app-group > app');
        if (apps.length > 0) {
            const appSection = document.createElement('div');
            appSection.className = 'wizard-appendices-preview';
            const hr = document.createElement('hr');
            appSection.appendChild(hr);
            apps.forEach(appEl => {
                const appBox = document.createElement('div');
                const labelEl = appEl.querySelector(':scope > label');
                const titleEl = appEl.querySelector(':scope > title');
                const labelText = labelEl ? labelEl.textContent.trim() : '';
                const titleText = titleEl ? titleEl.textContent.trim() : '';
                if (labelText || titleText) {
                    const heading = document.createElement('h1');
                    if (labelText && titleText) {
                        const sep = /[.:–—-]$/.test(labelText) ? ' ' : '. ';
                        heading.textContent = labelText + sep + titleText;
                    } else {
                        heading.textContent = labelText || titleText;
                    }
                    appBox.appendChild(heading);
                }
                Array.from(appEl.childNodes).forEach(child => {
                    if (child.nodeType === Node.ELEMENT_NODE) {
                        const tag = child.tagName.toLowerCase();
                        if (tag === 'label' || tag === 'title') return;
                        if (tag === 'sec') {
                            appBox.appendChild(processSec(child, 2));
                            return;
                        }
                    }
                    const converted = convertNode(child);
                    appBox.appendChild(converted instanceof DocumentFragment ? converted : converted);
                });
                appSection.appendChild(appBox);
            });
            htmlContainer.appendChild(appSection);
        }

        // Normalizar el resultado final
        htmlContainer.normalize();
        return htmlContainer;
    }

    // =========================================================================
    // Paso 1: Autores, filiaciones (granularidad SciELO) y correspondencia
    // =========================================================================

    _escapeHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    _showAffiliationsFeedback(type, message) {
        const box = $('#affiliations-feedback');
        if (!box.length) return;
        box.removeClass('alert-success alert-danger alert-info alert-warning')
            .addClass('alert-' + type)
            .text(message)
            .stop(true, true)
            .fadeIn(150);
        clearTimeout(this._affFeedbackTimer);
        this._affFeedbackTimer = setTimeout(() => {
            box.fadeOut(300);
        }, 4500);
    }

    _initAffiliationsListeners() {
        $('#add-affiliation-btn').off('click').on('click', () => {
            if (!this.affiliationsState) return;
            const newId = 'aff-new-' + (this._affNextTempId++);
            this.affiliationsState.affiliations.push({
                id: newId,
                original: '',
                orgname: '',
                orgdiv1: '',
                orgdiv2: '',
                city: '',
                state: '',
                countryCode: '',
                countryName: ''
            });
            this.setAffiliationsDirty(true);
            this._renderAffiliationsStep();
            const lastInput = document.querySelector('#affiliationsCatalog .aff-card:last-child .aff-input-original');
            if (lastInput) lastInput.focus();
        });

        $('#split-affiliations-btn').off('click').on('click', () => {
            this._splitSemicolonAffiliations();
        });

        $('#sync-affiliations-ojs-btn').off('click').on('click', async () => {
            if (!this.affiliationsState) return;
            if (!confirm(window.WIZARD_I18N.syncOjsConfirm)) {
                return;
            }
            await this.saveAffiliations(true);
        });
    }

    async loadAffiliations() {
        try {
            const payload = await $.ajax({
                url: this.engineUrl + '&op=affiliations',
                method: 'GET',
                dataType: 'json'
            });
            this._applyAffiliationsPayload(payload);
            this.setAffiliationsDirty(false);
        } catch (error) {
            console.error('Error loading affiliations:', error);
        }
    }

    _applyAffiliationsPayload(payload) {
        this.scieloEnabled = Boolean(payload.scieloEnabled);
        this.affiliationsAuthors = Array.isArray(payload.authors) ? payload.authors : [];
        this.affiliationsCountries = (payload.countries && typeof payload.countries === 'object') ? payload.countries : {};
        const data = payload.data || {};
        this.affiliationsState = {
            version: data.version || 1,
            affiliations: Array.isArray(data.affiliations) ? data.affiliations.map(a => ({
                id: String(a.id || ''),
                original: String(a.original || ''),
                orgname: String(a.orgname || ''),
                orgdiv1: String(a.orgdiv1 || ''),
                orgdiv2: String(a.orgdiv2 || ''),
                city: String(a.city || ''),
                state: String(a.state || ''),
                countryCode: String(a.countryCode || ''),
                countryName: String(a.countryName || '')
            })) : [],
            authorMap: (data.authorMap && typeof data.authorMap === 'object') ? JSON.parse(JSON.stringify(data.authorMap)) : {},
            correspondingAuthorIds: Array.isArray(data.correspondingAuthorIds) ? data.correspondingAuthorIds.map(String) : [],
            correspNotes: (data.correspNotes && typeof data.correspNotes === 'object') ? JSON.parse(JSON.stringify(data.correspNotes)) : {}
        };

        this.affiliationsAuthors.forEach(author => {
            const aid = String(author.id);
            if (!Array.isArray(this.affiliationsState.authorMap[aid])) {
                this.affiliationsState.authorMap[aid] = [];
            }
        });

        this._renderAffiliationsStep();
    }

    async saveAffiliations(syncOjs = false) {
        if (!this.affiliationsState) {
            return true;
        }
        showLoadingMask(syncOjs ? 'Guardando y sincronizando con OJS...' : 'Guardando filiaciones...');
        try {
            const response = await $.ajax({
                url: this.engineUrl + '&op=save_affiliations',
                method: 'POST',
                dataType: 'json',
                data: {
                    affiliations: JSON.stringify(this.affiliationsState),
                    syncOjs: syncOjs ? 1 : 0
                }
            });
            if (response && response.payload) {
                this._applyAffiliationsPayload(response.payload);
            }
            this.xml = await $.ajax({ url: this.engineUrl + '&op=xml', method: 'GET' });
            this.setAffiliationsDirty(false);
            hideLoadingMask();
            this._showAffiliationsFeedback(
                'success',
                syncOjs ? window.WIZARD_I18N.syncOjsSuccess : window.WIZARD_I18N.affSaveSuccess
            );
            return true;
        } catch (error) {
            hideLoadingMask();
            let msg = error.message || error.statusText || 'Error desconocido.';
            if (error.responseJSON && error.responseJSON.message) {
                msg = error.responseJSON.message;
            } else if (error.status === 401 || error.status === 403 || (error.responseText && error.responseText.includes('login'))) {
                msg = 'La sesión de OJS ha expirado. Por favor, abra una nueva pestaña, inicie sesión en OJS y vuelva a intentarlo.';
            }
            this._showAffiliationsFeedback('danger', window.WIZARD_I18N.affSaveError + ': ' + msg);
            this.error(window.WIZARD_I18N.affSaveError + ': ' + msg);
            return false;
        }
    }

    _getAffiliationUsageCounts() {
        const counts = {};
        if (!this.affiliationsState) return counts;
        const map = this.affiliationsState.authorMap || {};
        Object.keys(map).forEach(aid => {
            (map[aid] || []).forEach(affId => {
                counts[affId] = (counts[affId] || 0) + 1;
            });
        });
        return counts;
    }

    _splitSemicolonAffiliations() {
        if (!this.affiliationsState) return;
        const newAffs = [];
        const dedup = {};
        const oldToNewList = {};

        const registerPart = (text, template) => {
            const clean = text.trim().replace(/\s+/g, ' ');
            if (!clean) return null;
            const key = clean.toLowerCase() + '|' + (template.countryCode || '').toLowerCase();
            if (!dedup[key]) {
                const id = 'aff-split-' + (this._affNextTempId++);
                dedup[key] = id;
                newAffs.push({
                    id: id,
                    original: clean,
                    orgname: '',
                    orgdiv1: '',
                    orgdiv2: '',
                    city: '',
                    state: '',
                    countryCode: template.countryCode || '',
                    countryName: template.countryName || ''
                });
            }
            return dedup[key];
        };

        this.affiliationsState.affiliations.forEach(aff => {
            const parts = String(aff.original || '').split(/[;\n]+/).map(s => s.trim()).filter(Boolean);
            if (parts.length <= 1) {
                const key = (aff.original || '').trim().toLowerCase() + '|' + (aff.countryCode || '').toLowerCase();
                if (!dedup[key]) {
                    dedup[key] = aff.id;
                    newAffs.push(aff);
                }
                oldToNewList[aff.id] = [dedup[key]];
            } else {
                const ids = [];
                parts.forEach(part => {
                    const id = registerPart(part, aff);
                    if (id && !ids.includes(id)) ids.push(id);
                });
                oldToNewList[aff.id] = ids;
            }
        });

        const newAuthorMap = {};
        Object.keys(this.affiliationsState.authorMap).forEach(aid => {
            const mapped = [];
            (this.affiliationsState.authorMap[aid] || []).forEach(oldId => {
                (oldToNewList[oldId] || []).forEach(newId => {
                    if (!mapped.includes(newId)) mapped.push(newId);
                });
            });
            newAuthorMap[aid] = mapped;
        });

        this.affiliationsState.affiliations = newAffs;
        this.affiliationsState.authorMap = newAuthorMap;
        this.setAffiliationsDirty(true);
        this._renderAffiliationsStep();
    }

    _renderAffiliationsPreview() {
        const previewEl = document.getElementById('affiliationsLivePreview');
        if (!previewEl || !this.affiliationsState) return;

        const affs = this.affiliationsState.affiliations;
        const authorMap = this.affiliationsState.authorMap;
        const correspIds = new Set(this.affiliationsState.correspondingAuthorIds || []);

        // Calcular numeración efectiva igual que JATSFront (solo filiaciones asignadas si hay alguna)
        const referenced = new Set();
        Object.keys(authorMap).forEach(aid => {
            (authorMap[aid] || []).forEach(id => referenced.add(id));
        });
        const activeAffs = referenced.size > 0
            ? affs.filter(a => referenced.has(a.id))
            : affs;
        const idToNum = {};
        activeAffs.forEach((a, idx) => {
            idToNum[a.id] = idx + 1;
        });

        const authorHtmlParts = this.affiliationsAuthors.map(author => {
            const aid = String(author.id);
            const fullName = `${author.givenName || ''} ${author.familyName || ''}`.trim();
            const nums = (authorMap[aid] || [])
                .map(id => idToNum[id])
                .filter(Boolean);
            const isCorresp = correspIds.has(aid);
            let sup = nums.join(',');
            if (isCorresp) {
                sup += '*';
            }
            return `<span>${this._escapeHtml(fullName)}${sup ? `<sup>${this._escapeHtml(sup)}</sup>` : ''}</span>`;
        });

        const affLinesHtml = activeAffs.map((aff, idx) => {
            let text = (aff.original || '').trim();
            if (!text) {
                text = [aff.orgdiv2, aff.orgdiv1, aff.orgname, aff.city, aff.state, aff.countryName].filter(Boolean).join(', ');
            }
            const countryName = (aff.countryName || '').trim();
            if (countryName && text && !text.toLowerCase().endsWith(countryName.toLowerCase())) {
                text += ', ' + countryName;
            }
            return `<div><sup>${idx + 1}</sup> ${this._escapeHtml(text || '—')}</div>`;
        }).join('');

        previewEl.innerHTML = `
            <div class="aff-preview-byline">${authorHtmlParts.join(', ') || `<span class="text-muted">${this._escapeHtml(window.WIZARD_I18N.affNoAuthors)}</span>`}</div>
            <div class="aff-preview-list">${affLinesHtml || `<span class="text-muted">${this._escapeHtml(window.WIZARD_I18N.affNoAffiliations)}</span>`}</div>
        `;
    }

    _buildCountrySelectOptions(selectedCode, selectedName) {
        const countries = this.affiliationsCountries || {};
        let html = `<option value="">${this._escapeHtml(window.WIZARD_I18N.affCountryNone)}</option>`;
        let foundSelected = !selectedCode;
        Object.keys(countries).forEach(code => {
            const name = countries[code];
            const isSelected = selectedCode && code.toUpperCase() === selectedCode.toUpperCase();
            if (isSelected) foundSelected = true;
            html += `<option value="${this._escapeHtml(code)}" data-name="${this._escapeHtml(name)}" ${isSelected ? 'selected' : ''}>${this._escapeHtml(name)} (${this._escapeHtml(code)})</option>`;
        });
        if (selectedCode && !foundSelected) {
            const fallbackLabel = selectedName ? `${selectedName} (${selectedCode})` : selectedCode;
            html += `<option value="${this._escapeHtml(selectedCode)}" data-name="${this._escapeHtml(selectedName || selectedCode)}" selected>${this._escapeHtml(fallbackLabel)}</option>`;
        }
        return html;
    }

    _renderAffiliationsStep() {
        if (!this.affiliationsState) return;
        const catalogEl = document.getElementById('affiliationsCatalog');
        const authorsEl = document.getElementById('authorsAffiliationsList');
        if (!catalogEl || !authorsEl) return;

        const affs = this.affiliationsState.affiliations;
        const usageCounts = this._getAffiliationUsageCounts();

        // Mostrar botón de separar por ';' si alguna filiación tiene ';' o saltos de línea
        const hasSplittable = affs.some(a => /[;\n]/.test(a.original || ''));
        $('#split-affiliations-btn').toggle(hasSplittable);

        // 1. Renderizar catálogo de filiaciones
        if (affs.length === 0) {
            catalogEl.innerHTML = `<div class="alert alert-light border small text-muted mb-0">${this._escapeHtml(window.WIZARD_I18N.affNoAffiliations)}</div>`;
        } else {
            catalogEl.innerHTML = affs.map((aff, index) => {
                const count = usageCounts[aff.id] || 0;
                const hasScieloData = Boolean(aff.orgname || aff.orgdiv1 || aff.orgdiv2 || aff.city || aff.state);
                const scieloOpen = this._affExpandedScielo[aff.id] !== undefined ? this._affExpandedScielo[aff.id] : hasScieloData;
                const usageBadge = count > 0
                    ? `<span class="badge bg-info text-dark">${count} ${this._escapeHtml(window.WIZARD_I18N.affAuthorsCount)}</span>`
                    : `<span class="badge bg-warning text-dark">${this._escapeHtml(window.WIZARD_I18N.affUnassigned)}</span>`;

                const scieloSectionHtml = this.scieloEnabled ? `
                        <div class="mt-2">
                            <button type="button" class="btn btn-link btn-sm p-0 text-decoration-none aff-toggle-scielo">
                                <i class="fa-solid ${scieloOpen ? 'fa-chevron-down' : 'fa-chevron-right'} me-1"></i>
                                ${this._escapeHtml(window.WIZARD_I18N.affScieloToggle)}
                            </button>
                        </div>
                        <div class="aff-scielo-box" style="display: ${scieloOpen ? 'block' : 'none'};">
                            <div class="row g-2">
                                <div class="col-md-6">
                                    <label class="form-label small mb-1">${this._escapeHtml(window.WIZARD_I18N.affOrgname)}</label>
                                    <input type="text" class="form-control form-control-sm aff-field-input" data-field="orgname" value="${this._escapeHtml(aff.orgname)}">
                                </div>
                                <div class="col-md-6">
                                    <label class="form-label small mb-1">${this._escapeHtml(window.WIZARD_I18N.affOrgdiv1)}</label>
                                    <input type="text" class="form-control form-control-sm aff-field-input" data-field="orgdiv1" value="${this._escapeHtml(aff.orgdiv1)}">
                                </div>
                                <div class="col-md-4">
                                    <label class="form-label small mb-1">${this._escapeHtml(window.WIZARD_I18N.affOrgdiv2)}</label>
                                    <input type="text" class="form-control form-control-sm aff-field-input" data-field="orgdiv2" value="${this._escapeHtml(aff.orgdiv2)}">
                                </div>
                                <div class="col-md-4">
                                    <label class="form-label small mb-1">${this._escapeHtml(window.WIZARD_I18N.affCity)}</label>
                                    <input type="text" class="form-control form-control-sm aff-field-input" data-field="city" value="${this._escapeHtml(aff.city)}">
                                </div>
                                <div class="col-md-4">
                                    <label class="form-label small mb-1">${this._escapeHtml(window.WIZARD_I18N.affState)}</label>
                                    <input type="text" class="form-control form-control-sm aff-field-input" data-field="state" value="${this._escapeHtml(aff.state)}">
                                </div>
                            </div>
                        </div>` : '';

                return `
                <div class="aff-card" data-aff-index="${index}" data-aff-id="${this._escapeHtml(aff.id)}">
                    <div class="aff-card-header">
                        <div class="d-flex align-items-center gap-2">
                            <span class="aff-number-badge">${index + 1}</span>
                            ${usageBadge}
                        </div>
                        <div class="d-flex align-items-center gap-1">
                            <button type="button" class="btn btn-sm btn-outline-secondary aff-move-up" title="${this._escapeHtml(window.WIZARD_I18N.affMoveUp)}" ${index === 0 ? 'disabled' : ''}>
                                <i class="fa-solid fa-arrow-up"></i>
                            </button>
                            <button type="button" class="btn btn-sm btn-outline-secondary aff-move-down" title="${this._escapeHtml(window.WIZARD_I18N.affMoveDown)}" ${index === affs.length - 1 ? 'disabled' : ''}>
                                <i class="fa-solid fa-arrow-down"></i>
                            </button>
                            <button type="button" class="btn btn-sm btn-outline-danger aff-delete-btn" title="${this._escapeHtml(window.WIZARD_I18N.affDelete)}">
                                <i class="fa-solid fa-trash"></i>
                            </button>
                        </div>
                    </div>
                    <div class="p-2">
                        <div class="row g-2 align-items-end">
                            <div class="col-md-8">
                                <label class="form-label small mb-1">${this._escapeHtml(window.WIZARD_I18N.affOriginalLabel)}</label>
                                <input type="text" class="form-control form-control-sm aff-input-original" data-field="original" value="${this._escapeHtml(aff.original)}" placeholder="${this._escapeHtml(window.WIZARD_I18N.affOriginalPlaceholder)}">
                            </div>
                            <div class="col-md-4">
                                <label class="form-label small mb-1">${this._escapeHtml(window.WIZARD_I18N.affCountryLabel)}</label>
                                <select class="form-select form-select-sm aff-select-country">
                                    ${this._buildCountrySelectOptions(aff.countryCode, aff.countryName)}
                                </select>
                            </div>
                        </div>
                        ${scieloSectionHtml}
                    </div>
                </div>`;
            }).join('');
        }

        // 2. Renderizar matriz de autores
        if (this.affiliationsAuthors.length === 0) {
            authorsEl.innerHTML = `<div class="alert alert-warning small mb-0">${this._escapeHtml(window.WIZARD_I18N.affNoAuthors)}</div>`;
        } else {
            const correspSet = new Set(this.affiliationsState.correspondingAuthorIds || []);
            authorsEl.innerHTML = this.affiliationsAuthors.map(author => {
                const aid = String(author.id);
                const fullName = `${author.givenName || ''} ${author.familyName || ''}`.trim();
                const assigned = this.affiliationsState.authorMap[aid] || [];
                const isCorresp = correspSet.has(aid);
                const correspNote = (this.affiliationsState.correspNotes && this.affiliationsState.correspNotes[aid]) || '';

                const chipsHtml = affs.map((aff, idx) => {
                    const isActive = assigned.includes(aff.id);
                    const tooltip = aff.original || aff.orgname || `#${idx + 1}`;
                    return `<button type="button" class="aff-chip ${isActive ? 'active' : ''}" data-author-id="${this._escapeHtml(aid)}" data-aff-id="${this._escapeHtml(aff.id)}" title="${this._escapeHtml(tooltip)}">
                        <span>${idx + 1}</span>
                    </button>`;
                }).join('');

                return `
                <div class="aff-author-card ${isCorresp ? 'is-corresponding' : ''}" data-author-id="${this._escapeHtml(aid)}">
                    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
                        <div>
                            <strong>${this._escapeHtml(fullName)}</strong>
                            ${author.email ? `<span class="text-muted small ms-2">&lt;${this._escapeHtml(author.email)}&gt;</span>` : ''}
                            ${author.isPrimaryContact ? `<span class="badge bg-secondary ms-2">${this._escapeHtml(window.WIZARD_I18N.affPrimaryOjs)}</span>` : ''}
                            ${author.ojsAffiliation ? `<div class="text-muted" style="font-size:0.78rem;">${this._escapeHtml(window.WIZARD_I18N.affOjsOriginalHint)} ${this._escapeHtml(author.ojsAffiliation)}</div>` : ''}
                        </div>
                        <div class="form-check form-switch mb-0">
                            <input class="form-check-input aff-corresp-toggle" type="checkbox" id="corresp-author-${this._escapeHtml(aid)}" data-author-id="${this._escapeHtml(aid)}" ${isCorresp ? 'checked' : ''}>
                            <label class="form-check-label small fw-semibold" for="corresp-author-${this._escapeHtml(aid)}">${this._escapeHtml(window.WIZARD_I18N.affCorresponding)}</label>
                        </div>
                    </div>
                    <div class="d-flex flex-wrap align-items-center gap-2 mt-2">
                        ${chipsHtml || `<span class="text-muted small">${this._escapeHtml(window.WIZARD_I18N.affNoAffiliations)}</span>`}
                    </div>
                    ${isCorresp ? `
                    <div class="mt-2">
                        <input type="text" class="form-control form-control-sm aff-corresp-note-input" data-author-id="${this._escapeHtml(aid)}" value="${this._escapeHtml(correspNote)}" placeholder="${this._escapeHtml(window.WIZARD_I18N.affCorrespNotePlaceholder)}">
                    </div>` : ''}
                </div>`;
            }).join('');
        }

        // 3. Vincular eventos del catálogo y matriz
        this._bindAffiliationsCardEvents();
        this._renderAffiliationsPreview();
    }

    _bindAffiliationsCardEvents() {
        const self = this;
        const affs = this.affiliationsState.affiliations;

        $('#affiliationsCatalog .aff-input-original, #affiliationsCatalog .aff-field-input').on('input', function () {
            const idx = parseInt($(this).closest('.aff-card').data('aff-index'), 10);
            const field = $(this).data('field');
            if (!isNaN(idx) && affs[idx] && field) {
                affs[idx][field] = $(this).val();
                self.setAffiliationsDirty(true);
                self._renderAffiliationsPreview();
                if (field === 'original') {
                    const hasSplittable = affs.some(a => /[;\n]/.test(a.original || ''));
                    $('#split-affiliations-btn').toggle(hasSplittable);
                }
            }
        });

        $('#affiliationsCatalog .aff-select-country').on('change', function () {
            const idx = parseInt($(this).closest('.aff-card').data('aff-index'), 10);
            if (!isNaN(idx) && affs[idx]) {
                const code = $(this).val() || '';
                const selectedOpt = this.options[this.selectedIndex];
                const name = code && selectedOpt ? (selectedOpt.getAttribute('data-name') || '') : '';
                affs[idx].countryCode = code;
                affs[idx].countryName = name;
                self.setAffiliationsDirty(true);
                self._renderAffiliationsPreview();
            }
        });

        $('#affiliationsCatalog .aff-toggle-scielo').on('click', function () {
            const card = $(this).closest('.aff-card');
            const affId = String(card.data('aff-id'));
            const box = card.find('.aff-scielo-box');
            const isVisible = box.is(':visible');
            box.toggle(!isVisible);
            self._affExpandedScielo[affId] = !isVisible;
            $(this).find('i').toggleClass('fa-chevron-down', !isVisible).toggleClass('fa-chevron-right', isVisible);
        });

        $('#affiliationsCatalog .aff-move-up').on('click', function () {
            const idx = parseInt($(this).closest('.aff-card').data('aff-index'), 10);
            if (idx > 0 && affs[idx]) {
                const tmp = affs[idx - 1];
                affs[idx - 1] = affs[idx];
                affs[idx] = tmp;
                self._reorderAuthorMapsByCatalog();
                self.setAffiliationsDirty(true);
                self._renderAffiliationsStep();
            }
        });

        $('#affiliationsCatalog .aff-move-down').on('click', function () {
            const idx = parseInt($(this).closest('.aff-card').data('aff-index'), 10);
            if (idx >= 0 && idx < affs.length - 1) {
                const tmp = affs[idx + 1];
                affs[idx + 1] = affs[idx];
                affs[idx] = tmp;
                self._reorderAuthorMapsByCatalog();
                self.setAffiliationsDirty(true);
                self._renderAffiliationsStep();
            }
        });

        $('#affiliationsCatalog .aff-delete-btn').on('click', function () {
            const card = $(this).closest('.aff-card');
            const idx = parseInt(card.data('aff-index'), 10);
            if (isNaN(idx) || !affs[idx]) return;
            const affId = affs[idx].id;
            const counts = self._getAffiliationUsageCounts();
            if ((counts[affId] || 0) > 0 && !confirm(window.WIZARD_I18N.affDeleteConfirm)) {
                return;
            }
            affs.splice(idx, 1);
            Object.keys(self.affiliationsState.authorMap).forEach(aid => {
                self.affiliationsState.authorMap[aid] = (self.affiliationsState.authorMap[aid] || []).filter(id => id !== affId);
            });
            delete self._affExpandedScielo[affId];
            self.setAffiliationsDirty(true);
            self._renderAffiliationsStep();
        });

        $('#authorsAffiliationsList .aff-chip').on('click', function () {
            const aid = String($(this).data('author-id'));
            const affId = String($(this).data('aff-id'));
            const list = self.affiliationsState.authorMap[aid] || [];
            const pos = list.indexOf(affId);
            if (pos >= 0) {
                list.splice(pos, 1);
            } else {
                list.push(affId);
            }
            // Mantener los chips asignados ordenados según el orden del catálogo
            const orderIndex = {};
            affs.forEach((a, i) => { orderIndex[a.id] = i; });
            list.sort((a, b) => (orderIndex[a] ?? 9999) - (orderIndex[b] ?? 9999));
            self.affiliationsState.authorMap[aid] = list;
            self.setAffiliationsDirty(true);
            self._renderAffiliationsStep();
        });

        $('#authorsAffiliationsList .aff-corresp-toggle').on('change', function () {
            const aid = String($(this).data('author-id'));
            const checked = $(this).is(':checked');
            let list = self.affiliationsState.correspondingAuthorIds || [];
            if (checked) {
                if (!list.includes(aid)) list.push(aid);
            } else {
                list = list.filter(id => id !== aid);
            }
            self.affiliationsState.correspondingAuthorIds = list;
            self.setAffiliationsDirty(true);
            self._renderAffiliationsStep();
        });

        $('#authorsAffiliationsList .aff-corresp-note-input').on('input', function () {
            const aid = String($(this).data('author-id'));
            self.affiliationsState.correspNotes[aid] = $(this).val();
            self.setAffiliationsDirty(true);
        });
    }

    _reorderAuthorMapsByCatalog() {
        const orderIndex = {};
        (this.affiliationsState.affiliations || []).forEach((a, i) => {
            orderIndex[a.id] = i;
        });
        Object.keys(this.affiliationsState.authorMap || {}).forEach(aid => {
            this.affiliationsState.authorMap[aid] = (this.affiliationsState.authorMap[aid] || [])
                .slice()
                .sort((a, b) => (orderIndex[a] ?? 9999) - (orderIndex[b] ?? 9999));
        });
    }

    /* ============================================================
     *  PASO 1: PORTADA Y METADATOS (FRONT MULTILINGÜE)
     * ============================================================ */

    _showFrontMetaFeedback(type, message) {
        const box = $('#front-meta-feedback');
        if (!box.length) return;
        box.removeClass('alert-success alert-danger alert-warning alert-info')
            .addClass('alert-' + type)
            .text(message)
            .stop(true, true)
            .fadeIn(150);
        clearTimeout(this._frontMetaFeedbackTimer);
        this._frontMetaFeedbackTimer = setTimeout(() => {
            box.fadeOut(300);
        }, 5000);
    }

    _initFrontMetaListeners() {
        $('#front-meta-form').off('submit').on('submit', (e) => {
            e.preventDefault();
        });

        $('#front-meta-form').off('input.fmScalar change.fmScalar', '.fm-scalar-input')
            .on('input.fmScalar change.fmScalar', '.fm-scalar-input', (event) => {
                if (!this.frontMetaState) return;
                const el = event.currentTarget;
                if (el.readOnly) return;
                const field = el.dataset.fmScalar;
                if (!field) return;
                this.frontMetaState[field] = el.value;
                if (field === 'issueCoverUrl') {
                    this._renderFrontMetaCoverPreview(el.value);
                }
                this.setFrontMetaDirty(true);
            });

        $('#sync-front-meta-ojs-btn').off('click').on('click', async () => {
            if (!this.frontMetaState) return;
            if (!confirm(window.WIZARD_I18N.frontMetaSyncOjsConfirm || window.WIZARD_I18N.syncOjsConfirm)) {
                return;
            }
            await this.saveFrontMeta(true);
        });

        $('#reload-front-meta-ojs-btn').off('click').on('click', async () => {
            if (!confirm(window.WIZARD_I18N.frontMetaReloadOjsConfirm || '¿Recargar los datos actuales desde OJS? Se sobrescribirán los cambios no sincronizados del formulario.')) {
                return;
            }
            showLoadingMask('Recargando metadatos desde OJS...');
            try {
                await this.loadFrontMeta(true);
                this.setFrontMetaDirty(true);
                hideLoadingMask();
                this._showFrontMetaFeedback('info', window.WIZARD_I18N.frontMetaReloadOjsSuccess || 'Metadatos recargados desde OJS. Guarde o cambie de paso para actualizar el XML-JATS.');
            } catch (error) {
                hideLoadingMask();
                this._showFrontMetaFeedback('danger', (window.WIZARD_I18N.frontMetaSaveError || 'Error') + ': ' + (error.message || error.statusText || 'Error'));
            }
        });

        $('#article-locale-select').off('change').on('change', async (event) => {
            const newLocale = $(event.currentTarget).val();
            if (!newLocale) return;

            this.frontMetaArticleLocale = newLocale;
            const localeCodes = Object.keys(this.frontMetaSupportedLocales || {});
            if (localeCodes.includes(newLocale)) {
                Object.keys(this.frontMetaFieldLocales).forEach((field) => {
                    this.frontMetaFieldLocales[field] = newLocale;
                });
                this._renderFrontMetaForm();
            }

            if (this.frontMetaDirty && this.frontMetaState) {
                await this.saveFrontMeta(false);
                return;
            }

            showLoadingMask('Actualizando idioma del documento...');
            try {
                await $.ajax({
                    url: this.engineUrl + '&op=set_locale',
                    method: 'POST',
                    dataType: 'json',
                    data: { locale: newLocale }
                });
                this.xml = await $.ajax({ url: this.engineUrl + '&op=xml', method: 'GET' });
                hideLoadingMask();
                this._showFrontMetaFeedback('success', window.WIZARD_I18N.articleLocaleUpdated || 'Idioma del documento actualizado.');
            } catch (error) {
                hideLoadingMask();
                let msg = error.message || error.statusText || 'Error desconocido.';
                if (error.responseJSON && error.responseJSON.message) {
                    msg = error.responseJSON.message;
                }
                this._showFrontMetaFeedback('danger', (window.WIZARD_I18N.articleLocaleError || 'Error al actualizar el idioma') + ': ' + msg);
            }
        });
    }

    async loadFrontMeta(reloadOjs = false) {
        try {
            const url = this.engineUrl + '&op=front_meta' + (reloadOjs ? '&reloadOjs=1' : '');
            const payload = await $.ajax({
                url: url,
                method: 'GET',
                dataType: 'json'
            });
            this._applyFrontMetaPayload(payload);
            if (!reloadOjs) {
                this.setFrontMetaDirty(false);
            }
        } catch (error) {
            console.error('Error loading front metadata:', error);
            if (reloadOjs) {
                throw error;
            }
        }
    }

    _applyFrontMetaPayload(payload) {
        const supported = (payload && payload.supportedLocales && typeof payload.supportedLocales === 'object')
            ? payload.supportedLocales
            : {};
        this.frontMetaSupportedLocales = supported;
        const localeCodes = Object.keys(supported);
        const defaultLocale = (payload && payload.articleLocale && localeCodes.includes(payload.articleLocale))
            ? payload.articleLocale
            : (localeCodes[0] || (payload && payload.articleLocale) || 'es_ES');
        this.frontMetaArticleLocale = defaultLocale;

        const localeSelect = document.getElementById('article-locale-select');
        if (localeSelect && defaultLocale) {
            localeSelect.value = defaultLocale;
        }

        const data = (payload && payload.data && typeof payload.data === 'object') ? payload.data : {};
        const cloneMap = (raw) => {
            const out = {};
            localeCodes.forEach((loc) => { out[loc] = ''; });
            if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
                Object.keys(raw).forEach((loc) => {
                    out[loc] = raw[loc] != null ? String(raw[loc]) : '';
                });
            }
            return out;
        };
        const cloneKeywordsMap = (raw) => {
            const out = {};
            localeCodes.forEach((loc) => { out[loc] = []; });
            if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
                Object.keys(raw).forEach((loc) => {
                    if (Array.isArray(raw[loc])) {
                        out[loc] = raw[loc].map((k) => String(k || '').trim()).filter(Boolean);
                    }
                });
            }
            return out;
        };

        this.frontMetaState = {
            version: data.version || 1,
            articleType: String(data.articleType || 'research-article'),
            title: cloneMap(data.title),
            subtitle: cloneMap(data.subtitle),
            abstract: cloneMap(data.abstract),
            keywords: cloneKeywordsMap(data.keywords),
            subject: cloneMap(data.subject),
            doi: String(data.doi || ''),
            datePublished: String(data.datePublished || ''),
            issueYear: String(data.issueYear || ''),
            volume: String(data.volume || ''),
            issue: String(data.issue || ''),
            elocationId: String(data.elocationId || ''),
            fpage: String(data.fpage || ''),
            lpage: String(data.lpage || ''),
            pageCount: String(data.pageCount || ''),
            dateReceived: String(data.dateReceived || ''),
            dateRevised: String(data.dateRevised || ''),
            dateAccepted: String(data.dateAccepted || ''),
            licenseUrl: String(data.licenseUrl || ''),
            licenseText: cloneMap(data.licenseText),
            issueCoverUrl: String(data.issueCoverUrl || ''),
            journalId: String(data.journalId || ''),
            journalTitle: cloneMap(data.journalTitle),
            journalAbbreviation: cloneMap(data.journalAbbreviation),
            printIssn: String(data.printIssn || ''),
            onlineIssn: String(data.onlineIssn || ''),
            publisherName: String(data.publisherName || ''),
        };

        const mlFields = ['title', 'subtitle', 'abstract', 'keywords', 'subject', 'licenseText', 'journalTitle', 'journalAbbreviation'];
        mlFields.forEach((field) => {
            if (!this.frontMetaFieldLocales[field] || !localeCodes.includes(this.frontMetaFieldLocales[field])) {
                this.frontMetaFieldLocales[field] = defaultLocale;
            }
        });

        this._renderFrontMetaForm();
    }

    _parseKeywordsString(str) {
        return String(str || '')
            .split(/\s*;\s*/)
            .map((s) => s.trim())
            .filter(Boolean);
    }

    _isFrontMetaLocaleFilled(field, type, locale) {
        if (!this.frontMetaState) return false;
        const map = this.frontMetaState[field];
        if (!map || typeof map !== 'object') return false;
        if (type === 'keywords') {
            return Array.isArray(map[locale]) && map[locale].some((k) => String(k || '').trim() !== '');
        }
        if (type === 'richtext') {
            return this._hasRichVisibleText(map[locale]);
        }
        return String(map[locale] || '').trim() !== '';
    }

    _hasRichVisibleText(html) {
        const raw = String(html || '');
        if (!raw.trim()) return false;
        if (raw.indexOf('<') === -1) return raw.trim() !== '';
        const doc = new DOMParser().parseFromString('<div>' + raw + '</div>', 'text/html');
        const text = (doc.body.textContent || '').replace(/\u00A0/g, ' ');
        return text.trim() !== '';
    }

    _sanitizeRichHref(href) {
        const clean = String(href || '').trim();
        if (!clean) return '';
        if (/^(https?:\/\/|mailto:)/i.test(clean)) {
            return clean;
        }
        return '';
    }

    _sanitizeRichHtml(rawInput) {
        const raw = String(rawInput || '').trim();
        if (!raw) return '';
        if (raw.indexOf('<') === -1) {
            return raw
                .replace(/\r\n|\r/g, '\n')
                .split(/\n{2,}/)
                .map((p) => p.trim())
                .filter(Boolean)
                .map((p) => '<p>' + this._escapeHtml(p).replace(/\n/g, '<br>') + '</p>')
                .join('');
        }

        const parser = new DOMParser();
        const doc = parser.parseFromString('<div id="fm-rt-root">' + raw + '</div>', 'text/html');
        const root = doc.getElementById('fm-rt-root');
        if (!root) return '';

        const blockTags = new Set(['p', 'div', 'li', 'blockquote', 'section', 'article', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
        const dropTags = new Set(['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'svg', 'head', 'meta', 'title']);
        const paragraphs = [];
        let currentBuf = '';

        const trimEdges = (html) => String(html || '')
            .trim()
            .replace(/^(?:\s|<br\s*\/?>)+/i, '')
            .replace(/(?:\s|<br\s*\/?>)+$/i, '')
            .trim();

        const flushBuf = () => {
            const trimmed = trimEdges(currentBuf);
            if (this._hasRichVisibleText(trimmed)) {
                paragraphs.push('<p>' + trimmed + '</p>');
            }
            currentBuf = '';
        };

        const collectInline = (node) => {
            if (node.nodeType === Node.TEXT_NODE) {
                const txt = (node.nodeValue || '').replace(/\u00A0/g, ' ').replace(/[\r\n\t]+/g, ' ');
                return this._escapeHtml(txt);
            }
            if (node.nodeType !== Node.ELEMENT_NODE) return '';
            const tag = node.tagName.toLowerCase();
            if (dropTags.has(tag)) return '';
            if (tag === 'br') return '<br>';

            let inner = '';
            node.childNodes.forEach((child) => { inner += collectInline(child); });

            if (tag === 'b' || tag === 'strong') {
                return this._hasRichVisibleText(inner) ? '<strong>' + inner + '</strong>' : '';
            }
            if (tag === 'i' || tag === 'em') {
                return this._hasRichVisibleText(inner) ? '<em>' + inner + '</em>' : '';
            }
            if (tag === 'sup') {
                return this._hasRichVisibleText(inner) ? '<sup>' + inner + '</sup>' : '';
            }
            if (tag === 'sub') {
                return this._hasRichVisibleText(inner) ? '<sub>' + inner + '</sub>' : '';
            }
            if (tag === 'a') {
                const href = this._sanitizeRichHref(node.getAttribute('href'));
                if (href && this._hasRichVisibleText(inner)) {
                    return '<a href="' + this._escapeHtml(href) + '">' + inner + '</a>';
                }
                return inner;
            }
            return inner;
        };

        const walkBlocks = (parent) => {
            parent.childNodes.forEach((child) => {
                if (child.nodeType === Node.ELEMENT_NODE) {
                    const tag = child.tagName.toLowerCase();
                    if (dropTags.has(tag)) return;
                    if (blockTags.has(tag)) {
                        flushBuf();
                        const hasNestedBlock = Array.from(child.childNodes).some(
                            (sub) => sub.nodeType === Node.ELEMENT_NODE && blockTags.has(sub.tagName.toLowerCase())
                        );
                        if (hasNestedBlock) {
                            walkBlocks(child);
                        } else {
                            let buf = '';
                            child.childNodes.forEach((sub) => { buf += collectInline(sub); });
                            currentBuf += buf;
                            flushBuf();
                        }
                        return;
                    }
                    if (tag === 'ul' || tag === 'ol') {
                        flushBuf();
                        walkBlocks(child);
                        return;
                    }
                }
                currentBuf += collectInline(child);
            });
        };

        walkBlocks(root);
        flushBuf();
        return paragraphs.join('');
    }

    _getClosestAnchorInEditor(editorEl) {
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return null;
        let node = sel.anchorNode;
        while (node && node !== editorEl) {
            if (node.nodeType === Node.ELEMENT_NODE && node.tagName.toLowerCase() === 'a') {
                return node;
            }
            node = node.parentNode;
        }
        return null;
    }

    _unwrapAnchorElement(anchorEl) {
        if (!anchorEl || !anchorEl.parentNode) return;
        const parent = anchorEl.parentNode;
        while (anchorEl.firstChild) {
            parent.insertBefore(anchorEl.firstChild, anchorEl);
        }
        parent.removeChild(anchorEl);
    }

    _initRichTextField(wrapper, field, activeLocale) {
        const editorEl = wrapper.querySelector('.fm-richtext-editor');
        const toolbarEl = wrapper.querySelector('.fm-richtext-toolbar');
        const linkbarEl = wrapper.querySelector('.fm-richtext-linkbar');
        const linkInput = wrapper.querySelector('.fm-richtext-link-input');
        const linkApplyBtn = wrapper.querySelector('.fm-richtext-link-apply');
        const linkRemoveBtn = wrapper.querySelector('.fm-richtext-link-remove');
        const linkCancelBtn = wrapper.querySelector('.fm-richtext-link-cancel');
        const selectEl = wrapper.querySelector('.fm-textarea-locale-select');
        const labelEl = wrapper.querySelector('.fm-richtext-label');

        if (!editorEl || !toolbarEl) return;

        let savedRange = null;
        let editingAnchor = null;

        const syncValue = () => {
            const loc = this.frontMetaFieldLocales[field] || activeLocale;
            this.frontMetaState[field][loc] = this._sanitizeRichHtml(editorEl.innerHTML);
            this._updateFrontMetaFieldStatus(wrapper);
            this.setFrontMetaDirty(true);
        };

        const updateToolbarState = () => {
            const sel = window.getSelection();
            const inEditor = sel && sel.rangeCount > 0 && editorEl.contains(sel.anchorNode);
            toolbarEl.querySelectorAll('.fm-richtext-btn[data-cmd]').forEach((btn) => {
                const cmd = btn.dataset.cmd;
                let active = false;
                if (inEditor) {
                    if (cmd === 'link') {
                        active = Boolean(this._getClosestAnchorInEditor(editorEl));
                    } else if (cmd !== 'unlink') {
                        try {
                            active = document.queryCommandState(cmd);
                        } catch (e) {
                            active = false;
                        }
                    }
                }
                btn.classList.toggle('active', active);
                btn.setAttribute('aria-pressed', active ? 'true' : 'false');
            });

            const unlinkBtn = toolbarEl.querySelector('.fm-richtext-btn[data-cmd="unlink"]');
            if (unlinkBtn) {
                const insideLink = Boolean(inEditor && this._getClosestAnchorInEditor(editorEl));
                unlinkBtn.style.display = insideLink ? '' : 'none';
            }
        };

        const closeLinkbar = (restoreFocus = false) => {
            if (!linkbarEl) return;
            linkbarEl.classList.remove('open');
            savedRange = null;
            editingAnchor = null;
            if (restoreFocus) {
                editorEl.focus();
            }
        };

        const openLinkbar = () => {
            if (!linkbarEl || !linkInput) return;
            const sel = window.getSelection();
            editingAnchor = this._getClosestAnchorInEditor(editorEl);
            if (sel && sel.rangeCount > 0 && editorEl.contains(sel.anchorNode)) {
                savedRange = sel.getRangeAt(0).cloneRange();
            } else {
                savedRange = null;
            }
            linkInput.value = editingAnchor ? (editingAnchor.getAttribute('href') || '') : '';
            if (linkRemoveBtn) {
                linkRemoveBtn.style.display = editingAnchor ? '' : 'none';
            }
            linkbarEl.classList.add('open');
            linkInput.focus();
            linkInput.select();
        };

        const applyLink = () => {
            if (!linkInput) return;
            let rawUrl = linkInput.value.trim();
            if (!rawUrl) {
                if (editingAnchor) {
                    this._unwrapAnchorElement(editingAnchor);
                    closeLinkbar(true);
                    syncValue();
                    updateToolbarState();
                } else {
                    closeLinkbar(true);
                }
                return;
            }
            if (!/^(https?:\/\/|mailto:)/i.test(rawUrl)) {
                if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawUrl)) {
                    rawUrl = 'mailto:' + rawUrl;
                } else if (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(rawUrl)) {
                    rawUrl = 'https://' + rawUrl;
                }
            }
            const validHref = this._sanitizeRichHref(rawUrl);
            if (!validHref) {
                alert((window.WIZARD_I18N && window.WIZARD_I18N.fmRichLinkInvalid) || 'Introduzca una URL válida (https://..., http://... o mailto:...)');
                linkInput.focus();
                return;
            }

            editorEl.focus();
            if (editingAnchor && editorEl.contains(editingAnchor)) {
                editingAnchor.setAttribute('href', validHref);
            } else {
                const sel = window.getSelection();
                if (savedRange && sel) {
                    sel.removeAllRanges();
                    sel.addRange(savedRange);
                }
                if (sel && sel.rangeCount > 0 && !sel.isCollapsed && editorEl.contains(sel.anchorNode)) {
                    document.execCommand('createLink', false, validHref);
                } else {
                    const a = document.createElement('a');
                    a.href = validHref;
                    a.textContent = validHref;
                    if (sel && sel.rangeCount > 0 && editorEl.contains(sel.anchorNode)) {
                        const range = sel.getRangeAt(0);
                        range.deleteContents();
                        range.insertNode(a);
                        range.setStartAfter(a);
                        range.collapse(true);
                        sel.removeAllRanges();
                        sel.addRange(range);
                    } else {
                        editorEl.appendChild(a);
                    }
                }
            }

            closeLinkbar(true);
            syncValue();
            updateToolbarState();
        };

        if (labelEl) {
            labelEl.addEventListener('click', () => editorEl.focus());
        }

        toolbarEl.querySelectorAll('.fm-richtext-btn').forEach((btn) => {
            btn.addEventListener('mousedown', (e) => {
                // Evita perder la selección del editor al pulsar un botón de formato
                e.preventDefault();
            });
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                const cmd = btn.dataset.cmd;
                if (!cmd) return;
                if (cmd === 'link') {
                    if (linkbarEl && linkbarEl.classList.contains('open')) {
                        closeLinkbar(true);
                    } else {
                        openLinkbar();
                    }
                    return;
                }
                if (cmd === 'unlink') {
                    const anchor = this._getClosestAnchorInEditor(editorEl);
                    if (anchor) {
                        this._unwrapAnchorElement(anchor);
                        closeLinkbar(true);
                        syncValue();
                        updateToolbarState();
                    }
                    return;
                }
                editorEl.focus();
                if (cmd === 'superscript' && document.queryCommandState('subscript')) {
                    document.execCommand('subscript', false, null);
                } else if (cmd === 'subscript' && document.queryCommandState('superscript')) {
                    document.execCommand('superscript', false, null);
                }
                document.execCommand(cmd, false, null);
                syncValue();
                updateToolbarState();
            });
        });

        if (linkApplyBtn) {
            linkApplyBtn.addEventListener('click', applyLink);
        }
        if (linkRemoveBtn) {
            linkRemoveBtn.addEventListener('click', () => {
                if (editingAnchor) {
                    this._unwrapAnchorElement(editingAnchor);
                    syncValue();
                }
                closeLinkbar(true);
                updateToolbarState();
            });
        }
        if (linkCancelBtn) {
            linkCancelBtn.addEventListener('click', () => closeLinkbar(true));
        }
        if (linkInput) {
            linkInput.addEventListener('keydown', (e) => {
                if (e.isComposing) return;
                if (e.key === 'Enter') {
                    e.preventDefault();
                    applyLink();
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    closeLinkbar(true);
                }
            });
        }

        editorEl.addEventListener('input', () => {
            syncValue();
            updateToolbarState();
        });
        editorEl.addEventListener('keyup', updateToolbarState);
        editorEl.addEventListener('mouseup', updateToolbarState);
        editorEl.addEventListener('focus', updateToolbarState);

        // Evitar que al hacer clic en un enlace dentro del editor se navegue fuera
        editorEl.addEventListener('click', (e) => {
            const anchor = e.target.closest('a');
            if (anchor && editorEl.contains(anchor)) {
                e.preventDefault();
                updateToolbarState();
            }
        });

        // Saneado de pegado: conserva solo negrita, cursiva, sup, sub, enlaces y párrafos
        editorEl.addEventListener('paste', (e) => {
            e.preventDefault();
            const clipboard = e.clipboardData || window.clipboardData;
            const rawHtml = clipboard ? clipboard.getData('text/html') : '';
            const rawText = clipboard ? clipboard.getData('text/plain') : '';
            const cleanHtml = rawHtml
                ? this._sanitizeRichHtml(rawHtml)
                : this._sanitizeRichHtml(rawText);

            if (!cleanHtml) return;
            // Si el editor está vacío, insertamos los párrafos tal cual; si pegamos en medio de un párrafo y solo viene 1 <p>, insertamos su contenido inline
            const singleParaMatch = cleanHtml.match(/^<p>([\s\S]*)<\/p>$/);
            const isSinglePara = singleParaMatch && singleParaMatch[1].indexOf('</p>') === -1;
            const htmlToInsert = (isSinglePara && this._hasRichVisibleText(editorEl.innerHTML))
                ? singleParaMatch[1]
                : cleanHtml;

            document.execCommand('insertHTML', false, htmlToInsert);
            syncValue();
            updateToolbarState();
        });

        if (selectEl) {
            selectEl.addEventListener('change', () => {
                const nextLoc = selectEl.value;
                this.frontMetaFieldLocales[field] = nextLoc;
                closeLinkbar(false);
                const nextHtml = this.frontMetaState[field][nextLoc] != null
                    ? this._sanitizeRichHtml(this.frontMetaState[field][nextLoc])
                    : '';
                editorEl.innerHTML = nextHtml;
                editorEl.focus();
                updateToolbarState();
            });
        }
    }

    _updateFrontMetaFieldStatus(wrapperEl) {
        if (!wrapperEl || !this.frontMetaState) return;
        const field = wrapperEl.dataset.fmMl;
        const type = wrapperEl.dataset.fmType || 'text';
        const localeCodes = Object.keys(this.frontMetaSupportedLocales || {});
        if (localeCodes.length <= 1) return;

        let filled = 0;
        localeCodes.forEach((loc) => {
            if (this._isFrontMetaLocaleFilled(field, type, loc)) {
                filled++;
            }
        });
        const total = localeCodes.length;

        const statusEl = wrapperEl.querySelector('.fm-lang-status');
        if (statusEl) {
            statusEl.classList.remove('fm-lang-status-empty', 'fm-lang-status-partial', 'fm-lang-status-complete');
            const template = (window.WIZARD_I18N && window.WIZARD_I18N.frontMetaLangProgress) || '{filled} de {total} idiomas completados';
            const text = template.replace('{filled}', String(filled)).replace('{total}', String(total));

            if (filled === 0) {
                statusEl.classList.add('fm-lang-status-empty');
                statusEl.textContent = text;
            } else if (filled < total) {
                statusEl.classList.add('fm-lang-status-partial');
                statusEl.textContent = text;
            } else {
                statusEl.classList.add('fm-lang-status-complete');
                statusEl.innerHTML = `<span class="fm-lang-status-check" aria-hidden="true">&#10003;</span> ${this._escapeHtml(text)}`;
            }
        }

        const selectEl = wrapperEl.querySelector('.fm-locale-select, .fm-textarea-locale-select');
        if (selectEl) {
            Array.from(selectEl.options).forEach((opt) => {
                const loc = opt.value;
                const locName = this.frontMetaSupportedLocales[loc] || loc;
                const isFilled = this._isFrontMetaLocaleFilled(field, type, loc);
                opt.textContent = (isFilled ? '✓ ' : '○ ') + locName;
            });
        }
    }

    _renderFrontMetaKeywordsPreview(wrapperEl, list) {
        const previewEl = wrapperEl.querySelector('.fm-keywords-preview');
        if (!previewEl) return;
        const items = Array.isArray(list) ? list : [];
        previewEl.innerHTML = items
            .map((kw) => `<span class="fm-keyword-pill">${this._escapeHtml(kw)}</span>`)
            .join('');
    }

    _renderFrontMetaCoverPreview(url) {
        const previewEl = document.getElementById('fm-issueCoverPreview');
        if (!previewEl) return;
        const clean = String(url || '').trim();
        previewEl.innerHTML = '';
        if (clean && (/^https?:\/\//i.test(clean) || clean.startsWith('/'))) {
            const alt = (window.WIZARD_I18N && window.WIZARD_I18N.frontMetaCoverPreview) || 'Portada';
            const img = document.createElement('img');
            img.src = clean;
            img.alt = alt;
            img.addEventListener('error', () => {
                previewEl.style.display = 'none';
            });
            previewEl.appendChild(img);
            previewEl.style.display = '';
        } else {
            previewEl.style.display = 'none';
        }
    }

    _renderFrontMetaForm() {
        const formEl = document.getElementById('front-meta-form');
        if (!formEl || !this.frontMetaState) return;

        // 1. Campos escalares
        formEl.querySelectorAll('.fm-scalar-input').forEach((input) => {
            const field = input.dataset.fmScalar;
            if (!field) return;
            const val = this.frontMetaState[field] != null ? String(this.frontMetaState[field]) : '';
            if (input.tagName === 'SELECT' && val !== '' && !Array.from(input.options).some((o) => o.value === val)) {
                const opt = document.createElement('option');
                opt.value = val;
                opt.textContent = val;
                input.appendChild(opt);
            }
            input.value = val;
            if (input.classList.contains('fm-readonly-ojs')) {
                input.classList.toggle('fm-readonly-missing', val.trim() === '');
            }
        });

        this._renderFrontMetaCoverPreview(this.frontMetaState.issueCoverUrl);

        // 2. Campos multilingües
        const localeCodes = Object.keys(this.frontMetaSupportedLocales || {});
        const isMultilingual = localeCodes.length > 1;
        const langSelectAriaLabel = (window.WIZARD_I18N && window.WIZARD_I18N.frontMetaFieldLanguage) || 'Idioma del campo';
        const keywordsHint = (window.WIZARD_I18N && window.WIZARD_I18N.frontMetaKeywordsHint) || 'Separe las palabras clave con punto y coma (;)';
        const xmlOnlyBadgeText = (window.WIZARD_I18N && window.WIZARD_I18N.fmXmlOnlyBadge) || 'Solo XML';
        const xmlOnlyTooltip = (window.WIZARD_I18N && window.WIZARD_I18N.fmXmlOnlyTooltip) || 'Solo para el XML-JATS de este artículo (no se sincroniza con OJS)';
        const i18n = window.WIZARD_I18N || {};

        formEl.querySelectorAll('.fm-ml-field').forEach((wrapper) => {
            const field = wrapper.dataset.fmMl;
            const type = wrapper.dataset.fmType || 'text';
            const label = wrapper.dataset.fmLabel || field;
            const rows = parseInt(wrapper.dataset.fmRows || '4', 10) || 4;
            const isXmlOnly = wrapper.dataset.fmXmlOnly === '1';
            const xmlOnlyBadgeHtml = isXmlOnly
                ? ` <span class="fm-xml-only-badge" title="${this._escapeHtml(xmlOnlyTooltip)}"><i class="fa-solid fa-file-code" aria-hidden="true"></i> ${this._escapeHtml(xmlOnlyBadgeText)}</span>`
                : '';
            const activeLocale = (this.frontMetaFieldLocales[field] && localeCodes.includes(this.frontMetaFieldLocales[field]))
                ? this.frontMetaFieldLocales[field]
                : (this.frontMetaArticleLocale || localeCodes[0] || 'es_ES');
            this.frontMetaFieldLocales[field] = activeLocale;

            const inputId = 'fm-input-' + field;
            const labelId = 'fm-label-' + field;
            const statusId = 'fm-status-' + field;
            const hintId = 'fm-hint-' + field;
            const describedBy = [
                isMultilingual ? statusId : '',
                type === 'keywords' ? hintId : '',
            ].filter(Boolean).join(' ');

            let currentVal = '';
            if (type === 'keywords') {
                const arr = (this.frontMetaState[field] && Array.isArray(this.frontMetaState[field][activeLocale]))
                    ? this.frontMetaState[field][activeLocale]
                    : [];
                currentVal = arr.join('; ');
            } else {
                currentVal = (this.frontMetaState[field] && this.frontMetaState[field][activeLocale] != null)
                    ? String(this.frontMetaState[field][activeLocale])
                    : '';
            }

            const optionsHtml = localeCodes.map((loc) => {
                const locName = this.frontMetaSupportedLocales[loc] || loc;
                const isFilled = this._isFrontMetaLocaleFilled(field, type, loc);
                const selectedAttr = loc === activeLocale ? ' selected' : '';
                return `<option value="${this._escapeHtml(loc)}"${selectedAttr}>${isFilled ? '&#10003; ' : '&#9675; '}${this._escapeHtml(locName)}</option>`;
            }).join('');

            let html = '';
            if (type === 'richtext') {
                const safeHtml = this._sanitizeRichHtml(currentVal);
                html += `<div class="fm-ml-header">`;
                html += `<label id="${this._escapeHtml(labelId)}" class="form-label small fw-semibold d-flex align-items-center flex-wrap gap-1 fm-richtext-label"><span>${this._escapeHtml(label)}</span>${xmlOnlyBadgeHtml}</label>`;
                if (isMultilingual) {
                    html += `<select class="form-select form-select-sm fm-textarea-locale-select" aria-label="${this._escapeHtml(langSelectAriaLabel + ': ' + label)}">${optionsHtml}</select>`;
                }
                html += `</div>`;
                html += `<div class="fm-richtext-box">`;
                html += `  <div class="fm-richtext-toolbar" role="toolbar" aria-label="${this._escapeHtml(label)}">`;
                html += `    <button type="button" class="fm-richtext-btn" data-cmd="bold" aria-pressed="false" title="${this._escapeHtml(i18n.fmRichBold || 'Negrita')}"><strong>B</strong></button>`;
                html += `    <button type="button" class="fm-richtext-btn" data-cmd="italic" aria-pressed="false" title="${this._escapeHtml(i18n.fmRichItalic || 'Cursiva')}"><em>I</em></button>`;
                html += `    <button type="button" class="fm-richtext-btn" data-cmd="superscript" aria-pressed="false" title="${this._escapeHtml(i18n.fmRichSup || 'Superíndice')}">x<sup>2</sup></button>`;
                html += `    <button type="button" class="fm-richtext-btn" data-cmd="subscript" aria-pressed="false" title="${this._escapeHtml(i18n.fmRichSub || 'Subíndice')}">x<sub>2</sub></button>`;
                html += `    <span class="fm-richtext-sep" aria-hidden="true"></span>`;
                html += `    <button type="button" class="fm-richtext-btn" data-cmd="link" aria-pressed="false" title="${this._escapeHtml(i18n.fmRichLink || 'Insertar / editar enlace')}"><i class="fa-solid fa-link" aria-hidden="true"></i></button>`;
                html += `    <button type="button" class="fm-richtext-btn" data-cmd="unlink" style="display:none;" title="${this._escapeHtml(i18n.fmRichUnlink || 'Quitar enlace')}"><i class="fa-solid fa-link-slash" aria-hidden="true"></i></button>`;
                html += `  </div>`;
                html += `  <div class="fm-richtext-linkbar">`;
                html += `    <input type="url" class="form-control form-control-sm fm-richtext-link-input" placeholder="${this._escapeHtml(i18n.fmRichLinkPlaceholder || 'https://...')}" autocorrect="off" autocapitalize="none" spellcheck="false">`;
                html += `    <button type="button" class="btn btn-sm btn-primary fm-richtext-link-apply">${this._escapeHtml(i18n.fmRichLinkApply || 'Aplicar')}</button>`;
                html += `    <button type="button" class="btn btn-sm btn-outline-danger fm-richtext-link-remove" style="display:none;">${this._escapeHtml(i18n.fmRichUnlink || 'Quitar enlace')}</button>`;
                html += `    <button type="button" class="btn btn-sm btn-outline-secondary fm-richtext-link-cancel">${this._escapeHtml(i18n.fmRichLinkCancel || 'Cancelar')}</button>`;
                html += `  </div>`;
                html += `  <div class="fm-richtext-editor" id="${this._escapeHtml(inputId)}" contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="${this._escapeHtml(labelId)}"${describedBy ? ` aria-describedby="${this._escapeHtml(describedBy)}"` : ''}>${safeHtml}</div>`;
                html += `</div>`;
            } else if (type === 'textarea') {
                html += `<div class="fm-ml-header">`;
                html += `<label class="form-label small fw-semibold d-flex align-items-center flex-wrap gap-1" for="${this._escapeHtml(inputId)}"><span>${this._escapeHtml(label)}</span>${xmlOnlyBadgeHtml}</label>`;
                if (isMultilingual) {
                    html += `<select class="form-select form-select-sm fm-textarea-locale-select" aria-label="${this._escapeHtml(langSelectAriaLabel + ': ' + label)}">${optionsHtml}</select>`;
                }
                html += `</div>`;
                html += `<textarea class="form-control form-control-sm fm-ml-input" id="${this._escapeHtml(inputId)}" name="${this._escapeHtml(field)}" rows="${rows}"${describedBy ? ` aria-describedby="${this._escapeHtml(describedBy)}"` : ''}>${this._escapeHtml(currentVal)}</textarea>`;
            } else {
                html += `<label class="form-label small fw-semibold mb-1 d-flex align-items-center flex-wrap gap-1" for="${this._escapeHtml(inputId)}"><span>${this._escapeHtml(label)}</span>${xmlOnlyBadgeHtml}</label>`;
                if (isMultilingual) {
                    html += `<div class="input-group input-group-sm">`;
                    html += `<input type="text" class="form-control form-control-sm fm-ml-input" id="${this._escapeHtml(inputId)}" name="${this._escapeHtml(field)}" value="${this._escapeHtml(currentVal)}"${describedBy ? ` aria-describedby="${this._escapeHtml(describedBy)}"` : ''}>`;
                    html += `<select class="form-select form-select-sm fm-locale-select" aria-label="${this._escapeHtml(langSelectAriaLabel + ': ' + label)}">${optionsHtml}</select>`;
                    html += `</div>`;
                } else {
                    html += `<input type="text" class="form-control form-control-sm fm-ml-input" id="${this._escapeHtml(inputId)}" name="${this._escapeHtml(field)}" value="${this._escapeHtml(currentVal)}"${describedBy ? ` aria-describedby="${this._escapeHtml(describedBy)}"` : ''}>`;
                }
            }

            if (type === 'keywords') {
                html += `<div id="${this._escapeHtml(hintId)}" class="form-text mt-1 mb-0" style="font-size:0.75rem;">${this._escapeHtml(keywordsHint)}</div>`;
                html += `<div class="fm-keywords-preview"></div>`;
            }

            if (isMultilingual) {
                html += `<div id="${this._escapeHtml(statusId)}" class="fm-lang-status"></div>`;
            }

            wrapper.innerHTML = html;

            if (type === 'keywords') {
                this._renderFrontMetaKeywordsPreview(wrapper, this.frontMetaState[field][activeLocale]);
            }
            if (isMultilingual) {
                this._updateFrontMetaFieldStatus(wrapper);
            }

            if (type === 'richtext') {
                this._initRichTextField(wrapper, field, activeLocale);
                return;
            }

            const inputEl = wrapper.querySelector('.fm-ml-input');
            const selectEl = wrapper.querySelector('.fm-locale-select, .fm-textarea-locale-select');

            if (inputEl) {
                inputEl.addEventListener('input', () => {
                    const loc = this.frontMetaFieldLocales[field] || activeLocale;
                    if (type === 'keywords') {
                        const parsed = this._parseKeywordsString(inputEl.value);
                        this.frontMetaState[field][loc] = parsed;
                        this._renderFrontMetaKeywordsPreview(wrapper, parsed);
                    } else {
                        this.frontMetaState[field][loc] = inputEl.value;
                    }
                    this._updateFrontMetaFieldStatus(wrapper);
                    this.setFrontMetaDirty(true);
                });
            }

            if (selectEl) {
                selectEl.addEventListener('change', () => {
                    const nextLoc = selectEl.value;
                    this.frontMetaFieldLocales[field] = nextLoc;
                    if (inputEl) {
                        if (type === 'keywords') {
                            const arr = Array.isArray(this.frontMetaState[field][nextLoc]) ? this.frontMetaState[field][nextLoc] : [];
                            inputEl.value = arr.join('; ');
                            this._renderFrontMetaKeywordsPreview(wrapper, arr);
                        } else {
                            inputEl.value = this.frontMetaState[field][nextLoc] != null ? String(this.frontMetaState[field][nextLoc]) : '';
                        }
                        inputEl.focus();
                    }
                });
            }
        });
    }

    async saveFrontMeta(syncOjs = false) {
        if (!this.frontMetaState) {
            return true;
        }
        showLoadingMask(syncOjs ? 'Guardando y sincronizando metadatos con OJS...' : 'Guardando metadatos de portada...');
        try {
            const response = await $.ajax({
                url: this.engineUrl + '&op=save_front_meta',
                method: 'POST',
                dataType: 'json',
                data: {
                    frontMeta: JSON.stringify(this.frontMetaState),
                    articleLocale: this.frontMetaArticleLocale || '',
                    syncOjs: syncOjs ? 1 : 0
                }
            });
            if (response && response.payload) {
                this._applyFrontMetaPayload(response.payload);
            }
            this.xml = await $.ajax({ url: this.engineUrl + '&op=xml', method: 'GET' });
            this.setFrontMetaDirty(false);
            hideLoadingMask();
            this._showFrontMetaFeedback(
                'success',
                syncOjs
                    ? (window.WIZARD_I18N.frontMetaSyncOjsSuccess || 'Metadatos guardados y sincronizados con OJS.')
                    : (window.WIZARD_I18N.frontMetaSaveSuccess || 'Metadatos guardados y cabecera XML-JATS actualizada.')
            );
            return true;
        } catch (error) {
            hideLoadingMask();
            let msg = error.message || error.statusText || 'Error desconocido.';
            if (error.responseJSON && error.responseJSON.message) {
                msg = error.responseJSON.message;
            } else if (error.status === 401 || error.status === 403 || (error.responseText && error.responseText.includes('login'))) {
                msg = 'La sesión de OJS ha expirado. Por favor, abra una nueva pestaña, inicie sesión en OJS y vuelva a intentarlo.';
            }
            this._showFrontMetaFeedback('danger', (window.WIZARD_I18N.frontMetaSaveError || 'Error al guardar los metadatos') + ': ' + msg);
            this.error((window.WIZARD_I18N.frontMetaSaveError || 'Error al guardar los metadatos') + ': ' + msg);
            return false;
        }
    }

    _updateInvalidXmlPatchesBanner() {
        const banner = document.getElementById('xml-patches-invalid-banner');
        const textEl = document.getElementById('xml-patches-invalid-text');
        if (!banner || !textEl) return;

        const invalidPatches = (Array.isArray(this.xmlPatches) ? this.xmlPatches : []).filter(
            (p) => p && p.status === 'invalid'
        );
        if (invalidPatches.length > 0) {
            const tpl = (window.WIZARD_I18N && window.WIZARD_I18N.invalidXmlPatchesBanner) ||
                'Se han descartado {count} personalización(es) XML tras la última reconversión porque el origen ha cambiado. Revísalas en el Histórico del Editor XML.';
            textEl.textContent = tpl.replace('{count}', String(invalidPatches.length));
            banner.classList.remove('d-none');
            banner.classList.add('d-flex');
        } else {
            banner.classList.add('d-none');
            banner.classList.remove('d-flex');
        }
    }

    _initXmlEditorModalBridge() {
        const dialog = document.getElementById('xml-editor-dialog');
        const iframe = document.getElementById('xml-editor-iframe');
        const openHistBtn = document.getElementById('open-xml-editor-history-btn');

        if (openHistBtn) {
            openHistBtn.addEventListener('click', async () => {
                const ok = await this.flushPendingChanges();
                if (!ok) return;
                this.openXmlEditorModal('history');
            });
        }

        if (dialog) {
            // Protect against Esc closing the modal when unsaved edits exist inside the iframe
            dialog.addEventListener('cancel', (e) => {
                e.preventDefault();
                if (iframe && iframe.contentWindow) {
                    iframe.contentWindow.postMessage({ type: 'jatsXmlEditorRequestClose' }, window.location.origin);
                } else {
                    this.closeXmlEditorModal();
                }
            });
        }

        window.addEventListener('message', async (e) => {
            if (e.origin !== window.location.origin || !e.data || typeof e.data !== 'object') {
                return;
            }
            if (e.data.type === 'jatsXmlEditorDirtyState') {
                this._xmlEditorDirty = !!e.data.dirty;
            } else if (e.data.type === 'jatsXmlEditorSaved' || e.data.type === 'jatsXmlEditorReset') {
                this._xmlEditorDirty = false;
                try {
                    await this.loadDocuments();
                } catch (err) {
                    console.error('Error reloading wizard after XML edit:', err);
                }
            } else if (e.data.type === 'jatsXmlEditorClose') {
                this._xmlEditorDirty = false;
                this.closeXmlEditorModal();
            }
        });
    }

    openXmlEditorModal(initialTab = null) {
        const dialog = document.getElementById('xml-editor-dialog');
        const iframe = document.getElementById('xml-editor-iframe');
        if (!dialog || !iframe) {
            this.showOption('edit_xml', '_edit_xml');
            return;
        }
        let url = this.engineUrl + '&op=edit_xml';
        if (initialTab) {
            url += '&tab=' + encodeURIComponent(initialTab);
        }
        this._xmlEditorDirty = false;
        iframe.src = url;
        if (typeof dialog.showModal === 'function') {
            if (!dialog.open) {
                dialog.showModal();
            }
        } else {
            dialog.setAttribute('open', 'open');
        }
    }

    closeXmlEditorModal() {
        const dialog = document.getElementById('xml-editor-dialog');
        const iframe = document.getElementById('xml-editor-iframe');
        if (dialog && dialog.open) {
            if (typeof dialog.close === 'function') {
                dialog.close();
            } else {
                dialog.removeAttribute('open');
            }
        }
        if (iframe) {
            iframe.src = 'about:blank';
        }
    }


}
