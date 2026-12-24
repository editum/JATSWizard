<?php
import('plugins.generic.jatsWizard.classes.JATSFront');
import('plugins.generic.jatsWizard.classes.JatsAffiliations');
import('plugins.generic.jatsWizard.classes.JatsFrontMeta');
import('plugins.generic.jatsWizard.classes.JatsXmlPatchApplier');
import('plugins.generic.jatsWizard.classes.PipelineApiClient');
/**
 * WizardEngine
 * -------------------------
 * Motor del asistente de marcado integrado en OJS.
 * Reemplaza completamente toda la lógica antigua:
 *
 *  - Sin OUTPUTDIR
 *  - Sin SESSION nativo
 *  - Sin opinfo.json
 *  - Sin index.php externo
 */

class WizardEngine
{
    /** @var string Token de sesión único para soporte multipestaña */
    public $wizardToken;
    /** @var PipelineApiClient Cliente HTTP para el pipeline */
    private $apiClient;
    private $request;
    private $submission;
    private $baseUrl;
    private $plugin;

    public function setWizardToken($token)
    {
        $this->wizardToken = $token;
    }

    public function __construct($request, $plugin)
    {

        $context = $request->getContext();

        $pipelineUrl = $plugin->getSetting($context->getId(), 'pipelineUrl');
        if ($pipelineUrl === null) {
            $pipelineUrl = 'http://revistas.test.um.es/jats-pipeline';
        }

        $this->apiClient = new PipelineApiClient($pipelineUrl);

        $this->request = $request;

        define('JATSWIZARD_ASSETS_URL', $request->getBaseUrl() . '/' . $plugin->getPluginPath() . '/assets');

        if (!defined('JATSWIZARD_VERSION')) {
            if (method_exists($plugin, 'getAssetVersion')) {
                $pluginVersion = $plugin->getAssetVersion();
            } else {
                $versionXmlPath = $plugin->getPluginPath() . '/version.xml';
                $pluginVersion = '1.0.0';
                if (file_exists($versionXmlPath)) {
                    $versionXml = @simplexml_load_file($versionXmlPath);
                    if ($versionXml && isset($versionXml->release)) {
                        $pluginVersion = trim((string) $versionXml->release);
                    }
                }
            }
            define('JATSWIZARD_VERSION', $pluginVersion);
        }

        $this->plugin = $plugin;
    }
    public function setSubmission($submission)
    {
        $this->submission = $submission;
    }
    /**
     * Inicializa sesión de trabajo:
     *  - Crea workdir
     *  - Copia el docx del submission
     *  - Guarda front.xml
     */
    public function ensureWorkdir($submissionId, $submissionFileId)
    {

        if (empty($_SESSION['jatsWizardStates'][$this->wizardToken])) {
            $_SESSION['jatsWizardStates'][$this->wizardToken] = [
                'sessionId' => $submissionId . '/' . $submissionFileId,
            ];
        } else if ($_SESSION['jatsWizardStates'][$this->wizardToken]['sessionId'] !== $submissionId . '/' . $submissionFileId) {
            $this->clearWorkdir();
            $_SESSION['jatsWizardStates'][$this->wizardToken] = ['sessionId' => $submissionId . '/' . $submissionFileId];
        }

        $_SESSION['jatsWizardStates'][$this->wizardToken]['engineBaseUrl'] = $this->request->getDispatcher()->url(
            $this->request,
            ROUTE_PAGE,
            null,
            'jatsWizard',
            'engine',
            null,
            array(
                'submissionId' => $submissionId,
                'submissionFileId' => $submissionFileId,
                'wizardToken' => $this->wizardToken,
            )
        );

        $this->cleanupOrphanedWorkdirs();

        if (isset($_SESSION['jatsWizardStates'][$this->wizardToken]['workdir']) && is_dir($_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'])) {
            return $_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'];
        }

        $tmp = tempnam(sys_get_temp_dir(), 'jatswiz-');
        if (file_exists($tmp)) {
            unlink($tmp);
        }
        mkdir($tmp, 0777, true);
        mkdir($tmp . '/src', 0777, true);
        $_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'] = $tmp;
        return $tmp;
    }

    public function cleanupOrphanedWorkdirs()
    {
        $tmpDir = sys_get_temp_dir();
        $folders = glob($tmpDir . DIRECTORY_SEPARATOR . 'jatswiz-*', GLOB_ONLYDIR);
        if (is_array($folders)) {
            $threshold = time() - (24 * 3600); // 24 hours old
            foreach ($folders as $folder) {
                if (filemtime($folder) < $threshold) {
                    $this->_deleteDir($folder);
                }
            }
        }
    }

    public function clearWorkdir()
    {
        if (isset($_SESSION['jatsWizardStates'][$this->wizardToken]['workdir']) && is_dir($_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'])) {
            $this->_deleteDir($_SESSION['jatsWizardStates'][$this->wizardToken]['workdir']);
            unset($_SESSION['jatsWizardStates'][$this->wizardToken]['workdir']);
        }
    }
    private function _deleteDir($dirPath)
    {
        if (!is_dir($dirPath)) {
            return;
        }
        $files = array_diff(scandir($dirPath), array('.', '..'));
        foreach ($files as $file) {
            $fullPath = $dirPath . DIRECTORY_SEPARATOR . $file;
            if (is_dir($fullPath)) {
                $this->_deleteDir($fullPath);
            } else {
                unlink($fullPath);
            }
        }
        rmdir($dirPath);
    }
    public function setSubmissionFile($filePath, $submissionName)
    {

        $fileInfo = pathinfo($filePath);
        if ($fileInfo['extension'] === 'docx') {
            // DOCX → nueva sesión
            $this->loadDocx($filePath, $submissionName);
        } elseif ($fileInfo['extension'] === 'zip') {
            // ZIP → cargar sesión antigua
            $this->loadZip($filePath);
        } else {
            throw new Exception("Tipo de archivo no soportado");
        }
    }
    public function setOptions($request)
    {
        $opts = [
            'normalize' => $request->getUserVar('normalize') !== null,
            'rasterizeGraphics' => $request->getUserVar('rasterize-graphics') !== null,
        ];
        if ($request->getUserVar('do-automark') === null) {
            $opts['automarkStyle'] = null;
            $opts['automarkSetMixedCitations'] = false;
            $opts['automarkSetFiguresTitles'] = false;
            $opts['automarkSetTablesTitles'] = false;
            $opts['automarkSetTitlesReferences'] = false;
        } else {
            $opts['automarkStyle'] = $request->getUserVar('automark-citation-style');
            $opts['automarkSetFiguresTitles'] = $request->getUserVar('automark-set-figures-titles') !== null;
            $opts['automarkSetTablesTitles'] = $request->getUserVar('automark-set-tables-titles') !== null;
            $opts['automarkSetTitlesReferences'] = false;
        }
        if ($request->getUserVar('scielo-specific-use') !== null) {
            // Aplicar reglas SciELO
            $opts['automarkSetMixedCitations'] = true;
            $this->updateMarkedData(['specific-use' => 'scielo']);
        } else {
            $this->updateMarkedData(['specific-use' => null]);
        }
        $articleLocale = trim((string) $request->getUserVar('article-locale'));
        if ($articleLocale !== '') {
            $this->updateMarkedData(['articleLocale' => $articleLocale]);
        }
        $this->updateMarkedData(['opts' => $opts]);
    }
    public function getFileName()
    {
        return $this->getMarkedData('name');
    }
    public function getMarkedData($part = null)
    {
        $workdir = $_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'];
        $path = $workdir . '/src/marked_data.json';
        if (file_exists($path)) {
            $data = json_decode(file_get_contents($path), true) ?: [];
        } else {
            $data = [];
        }
        if ($part === null) {
            return $data;
        }
        return isset($data[$part]) ? $data[$part] : null;
    }
    public function getDocxPath()
    {
        return $_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'] . '/src/article.docx';
    }
    public function getXmlPath()
    {
        return $_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'] . '/article.xml';
    }
    public function getImagePath($img)
    {
        return $_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'] . '/' . $img;
    }
    public function clearPublications()
    {
        $workdir = $_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'];
        $formats = ['html', 'pdf'];
        foreach ($formats as $format) {
            if (file_exists($workdir . '/article.' . $format)) {
                unlink($workdir . '/article.' . $format);
            }
        }
        if (file_exists($workdir . '/style.css')) {
            unlink($workdir . '/style.css');
        }
    }
    public function generatePublication($format)
    {
        if (file_exists($this->getWorkdir() . '/article.' . $format)) {
            return;
        }
        $zipPath = $this->zipWorkdir();

        try {
            $this->apiClient->publishJats($zipPath, $this->getWorkdir());
        } finally {
            if (file_exists($zipPath)) {
                unlink($zipPath);
            }
        }
        if (!file_exists($this->getWorkdir() . '/article.' . $format)) {
            throw new Exception("Error al generar archivos de publicación en formato " . $format);
        }
    }
    public function loadDocx($docxPath, $submissionName)
    {
        copy($docxPath, $_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'] . '/src/article.docx');
        $marked_data = array(
            'name' => $submissionName,
            'csl' => array(),
            'version' => 1,
            'secs' => array(),
            'opts' => array(),
        );
        file_put_contents(
            $_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'] . '/src/marked_data.json',
            json_encode($marked_data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE)
        );
    }


    /**
     * Procesa un ZIP antiguo o nuevo
     */
    public function loadZip($zipPath)
    {
        $workdir = $_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'];

        $zip = new ZipArchive();
        if ($zip->open($zipPath) !== true) {
            throw new Exception("No se pudo abrir ZIP"); //TODO: Interacionalizar
        }
        $zip->extractTo($workdir);
        $zip->close();

        $jsonContent = @file_get_contents($workdir . '/src/marked_data.json');
        if ($jsonContent === false) {
            JatsWizardPlugin::log('ERROR', 'marked_data.json not found in ZIP', ['workdir' => $workdir]);
            throw new Exception("El ZIP no contiene una sesión válida (archivo no encontrado)");
        }

        $marked = json_decode($jsonContent, true);
        if (json_last_error() !== JSON_ERROR_NONE) {
            JatsWizardPlugin::log('ERROR', 'Invalid JSON in marked_data.json', ['error' => json_last_error_msg()]);
            throw new Exception("El ZIP no contiene una sesión válida (JSON corrupto)");
        }
        file_put_contents(
            $_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'] . '/src/marked_data.json',
            json_encode($marked, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE)
        );

        // Regenerar front.xml y actualizar <front> en article.xml con los metadatos actuales de OJS
        $this->refreshFront();
    }

    /**
     * Devuelve el mapa de idiomas soportados para envíos en la revista actual de OJS.
     *
     * @return array
     */
    public function getSupportedLocales()
    {
        $locales = [];
        if ($this->request) {
            $context = $this->request->getContext();
            if ($context && method_exists($context, 'getSupportedSubmissionLocaleNames')) {
                $locales = (array) $context->getSupportedSubmissionLocaleNames();
            }
        }
        if (empty($locales) && $this->submission && method_exists($this->submission, 'getLocale')) {
            $subLocale = (string) $this->submission->getLocale();
            if ($subLocale !== '') {
                $locales[$subLocale] = $subLocale;
            }
        }
        return $locales;
    }

    /**
     * Devuelve el locale efectivo para el XML-JATS de esta sesión de marcado
     * (override guardado en marked_data.json o, por defecto, el locale del envío en OJS).
     *
     * @return string
     */
    public function getArticleLocale()
    {
        $savedLocale = trim((string) $this->getMarkedData('articleLocale'));
        if ($savedLocale !== '') {
            return $savedLocale;
        }
        if ($this->submission && method_exists($this->submission, 'getLocale')) {
            $subLocale = trim((string) $this->submission->getLocale());
            if ($subLocale !== '') {
                return $subLocale;
            }
        }
        return 'es_ES';
    }

    /**
     * Actualiza el idioma del documento para esta sesión de marcado y regenera <front>.
     *
     * @param string $locale
     * @return string
     */
    public function setArticleLocale($locale)
    {
        $locale = trim((string) $locale);
        $supported = $this->getSupportedLocales();
        if ($locale === '' || (!empty($supported) && !array_key_exists($locale, $supported))) {
            throw new Exception('Idioma no válido para esta revista.');
        }

        $this->updateMarkedData(['articleLocale' => $locale]);
        $this->refreshFront();
        return $locale;
    }

    public function generateFromXml($return = false)
    {
        $workdir = $_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'];

        // Extraer metadatos JATS front del submission (con respaldo en marked_data si OJS aún no tiene jatsAffiliations/jatsFrontMeta)
        $jatsFront = new JATSFront($this->getMarkedData('specific-use'));
        $jatsFront->setDocumentMeta(
            $this->request,
            $this->submission,
            $this->getMarkedData('jatsAffiliations'),
            $this->getArticleLocale(),
            $this->getMarkedData('jatsFrontMeta')
        );
        if ($return) {
            return $jatsFront->saveXML();
        }
        file_put_contents($workdir . '/src/front.xml', $jatsFront->saveXML());
    }

    /**
     * Regenera src/front.xml y actualiza el bloque <front> de article.xml (si existe)
     * con los metadatos actuales de OJS, invalidando publicaciones previas (HTML/PDF).
     */
    public function refreshFront()
    {
        if (!$this->submission || !$this->request) {
            return;
        }

        $workdir = $_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'];
        $this->generateFromXml();

        $articleXmlPath = $workdir . '/article.xml';
        if (file_exists($articleXmlPath)) {
            $jats = new JATSFront($this->getMarkedData('specific-use'), $articleXmlPath);
            if ($jats->article) {
                $jats->setDocumentMeta(
                    $this->request,
                    $this->submission,
                    $this->getMarkedData('jatsAffiliations'),
                    $this->getArticleLocale(),
                    $this->getMarkedData('jatsFrontMeta')
                );
                $xmlPatches = $this->getMarkedData('xmlPatches');
                if (is_array($xmlPatches) && !empty($xmlPatches)) {
                    $frontPatches = JatsXmlPatchApplier::filterFrontPatches($xmlPatches);
                    if (!empty($frontPatches)) {
                        $applier = new JatsXmlPatchApplier();
                        $applier->apply($jats, $frontPatches);
                    }
                }
                $jats->save($articleXmlPath);
                $this->clearPublications();
            }
        }
    }

    /**
     * Devuelve en una única respuesta combinada todos los datos iniciales que necesita
     * el asistente al arrancar: XML del artículo, marked_data.json, metadatos de portada
     * y catálogo de autores/filiaciones.
     *
     * @return array
     */
    public function getInitDataPayload()
    {
        $xmlPath = $this->getXmlPath();
        $xmlContent = ($xmlPath && file_exists($xmlPath)) ? file_get_contents($xmlPath) : '';
        if ($xmlContent === false) {
            $xmlContent = '';
        }

        return [
            'xml' => $xmlContent,
            'markedData' => $this->getMarkedData(),
            'frontMeta' => $this->getFrontMetaPayload(false),
            'affiliations' => $this->getAffiliationsPayload(),
        ];
    }

    /**
     * Devuelve los metadatos del <front> (revista, artículo, títulos, resumen, keywords,
     * número/paginación, historial editorial, licencia y portada) para el paso
     * "Portada y Metadatos" del asistente.
     *
     * @param bool $forceOjs Si es true, ignora los valores guardados y extrae frescos desde OJS
     * @return array
     */
    public function getFrontMetaPayload($forceOjs = false)
    {
        $supportedLocales = $this->getSupportedLocales();
        $articleLocale = $this->getArticleLocale();
        $localeKeys = array_keys($supportedLocales);

        $publication = $this->submission ? $this->submission->getCurrentPublication() : null;
        $jatsHelper = new JATSFront($this->getMarkedData('specific-use'));
        $historyDates = $this->submission ? $jatsHelper->extractHistoryDates($this->submission) : [];
        $ojsDefaults = JatsFrontMeta::extractFromOjs(
            $this->request,
            $this->submission,
            $supportedLocales,
            $articleLocale,
            $historyDates
        );

        $saved = null;
        $source = 'ojs_live';
        if (!$forceOjs) {
            $savedRaw = $publication ? $publication->getData('jatsFrontMeta') : null;
            $saved = JatsFrontMeta::parse($savedRaw);
            if ($saved !== null) {
                $source = 'ojs_publication';
            } else {
                $markedFallback = JatsFrontMeta::parse($this->getMarkedData('jatsFrontMeta'));
                if ($markedFallback !== null) {
                    $saved = $markedFallback;
                    $source = 'marked_data';
                }
            }
        }

        $resolved = JatsFrontMeta::resolve($saved, $ojsDefaults, $localeKeys);

        return [
            'source' => $source,
            'articleLocale' => $articleLocale,
            'submissionLocale' => $this->submission ? (string) $this->submission->getLocale() : $articleLocale,
            'supportedLocales' => $supportedLocales,
            'articleTypes' => JatsFrontMeta::getArticleTypeOptions(),
            'data' => $resolved,
        ];
    }

    /**
     * Guarda los metadatos de portada y front en la Publication de OJS (jatsFrontMeta)
     * y en marked_data.json, regenera <front> en article.xml y, opcionalmente,
     * sincroniza los campos nativos del artículo en la Publication de OJS.
     *
     * @param array $payload
     * @param bool $syncToOjs
     * @param string|null $articleLocale
     * @return array
     */
    public function saveFrontMeta(array $payload, $syncToOjs = false, $articleLocale = null)
    {
        if (!$this->submission) {
            throw new Exception('No submission loaded.');
        }

        $publication = $this->submission->getCurrentPublication();
        if (!$publication) {
            throw new Exception('No current publication found.');
        }

        $supportedLocales = $this->getSupportedLocales();
        $localeKeys = array_keys($supportedLocales);

        if ($articleLocale !== null && trim((string) $articleLocale) !== '') {
            $locTrim = trim((string) $articleLocale);
            if (empty($supportedLocales) || array_key_exists($locTrim, $supportedLocales)) {
                $this->updateMarkedData(['articleLocale' => $locTrim]);
            }
        }

        $normalized = JatsFrontMeta::normalize($payload, $localeKeys);
        $encoded = JatsFrontMeta::encode($normalized, $localeKeys);

        $publicationParams = ['jatsFrontMeta' => $encoded];
        $syncedFields = [];

        if ($syncToOjs) {
            $schemaService = Services::get('schema');
            $pubSchema = $schemaService ? $schemaService->get(SCHEMA_PUBLICATION) : null;
            $schemaProps = ($pubSchema && isset($pubSchema->properties)) ? $pubSchema->properties : null;

            // Título multilingüe
            if (!$schemaProps || isset($schemaProps->title)) {
                $existingTitle = is_array($publication->getData('title')) ? $publication->getData('title') : [];
                $mergedTitle = $existingTitle;
                foreach ($localeKeys as $loc) {
                    $mergedTitle[$loc] = isset($normalized['title'][$loc]) ? $normalized['title'][$loc] : '';
                }
                $publicationParams['title'] = $mergedTitle;
                $syncedFields[] = 'title';
            }

            // Subtítulo multilingüe
            if (!$schemaProps || isset($schemaProps->subtitle)) {
                $existingSubtitle = is_array($publication->getData('subtitle')) ? $publication->getData('subtitle') : [];
                $mergedSubtitle = $existingSubtitle;
                foreach ($localeKeys as $loc) {
                    $mergedSubtitle[$loc] = isset($normalized['subtitle'][$loc]) ? $normalized['subtitle'][$loc] : '';
                }
                $publicationParams['subtitle'] = $mergedSubtitle;
                $syncedFields[] = 'subtitle';
            }

            // Resumen multilingüe (HTML saneado con formato básico compatible con OJS)
            if (!$schemaProps || isset($schemaProps->abstract)) {
                $existingAbstract = is_array($publication->getData('abstract')) ? $publication->getData('abstract') : [];
                $mergedAbstract = $existingAbstract;
                foreach ($localeKeys as $loc) {
                    $rawAbstract = isset($normalized['abstract'][$loc]) ? $normalized['abstract'][$loc] : '';
                    $mergedAbstract[$loc] = JatsFrontMeta::sanitizeAbstractHtml($rawAbstract);
                }
                $publicationParams['abstract'] = $mergedAbstract;
                $syncedFields[] = 'abstract';
            }

            // Palabras clave multilingües
            if (!$schemaProps || isset($schemaProps->keywords)) {
                $existingKeywords = is_array($publication->getData('keywords')) ? $publication->getData('keywords') : [];
                $mergedKeywords = $existingKeywords;
                foreach ($localeKeys as $loc) {
                    $mergedKeywords[$loc] = (isset($normalized['keywords'][$loc]) && is_array($normalized['keywords'][$loc]))
                        ? array_values($normalized['keywords'][$loc])
                        : [];
                }
                $publicationParams['keywords'] = $mergedKeywords;
                $syncedFields[] = 'keywords';
            }

            // e-location ID
            if (!$schemaProps || isset($schemaProps->elocationId)) {
                $publicationParams['elocationId'] = $normalized['elocationId'] !== '' ? $normalized['elocationId'] : null;
                $syncedFields[] = 'elocationId';
            }

            // Total de páginas (pageCount)
            if (!$schemaProps || isset($schemaProps->pageCount)) {
                $publicationParams['pageCount'] = $normalized['pageCount'] !== '' ? $normalized['pageCount'] : null;
                $syncedFields[] = 'pageCount';
            }

            // Páginas (fpage-lpage)
            if (!$schemaProps || isset($schemaProps->pages)) {
                $fpage = trim((string) ($normalized['fpage'] ?? ''));
                $lpage = trim((string) ($normalized['lpage'] ?? ''));
                if ($fpage !== '' && $lpage !== '') {
                    $pagesStr = ($fpage === $lpage) ? $fpage : ($fpage . '-' . $lpage);
                } elseif ($fpage !== '') {
                    $pagesStr = $fpage;
                } elseif ($lpage !== '') {
                    $pagesStr = $lpage;
                } else {
                    $pagesStr = null;
                }
                $publicationParams['pages'] = $pagesStr;
                $syncedFields[] = 'pages';
            }

            // Fecha de publicación
            if (!$schemaProps || isset($schemaProps->datePublished)) {
                $publicationParams['datePublished'] = $normalized['datePublished'] !== '' ? $normalized['datePublished'] : null;
                $syncedFields[] = 'datePublished';
            }

            // URL de licencia
            if (!$schemaProps || isset($schemaProps->licenseUrl)) {
                $publicationParams['licenseUrl'] = $normalized['licenseUrl'] !== '' ? $normalized['licenseUrl'] : null;
                $syncedFields[] = 'licenseUrl';
            }
        }

        $publicationService = Services::get('publication');
        $publication = $publicationService->edit($publication, $publicationParams, $this->request);

        // Respaldo portable dentro del workdir / .mark.zip
        $this->updateMarkedData(['jatsFrontMeta' => $normalized]);

        // Recargar submission con los cambios persistidos y regenerar <front>
        $this->submission = Services::get('submission')->get($this->submission->getId());
        $this->refreshFront();

        return [
            'status' => 'ok',
            'syncedToOjs' => (bool) $syncToOjs,
            'syncedFields' => $syncedFields,
            'articleLocale' => $this->getArticleLocale(),
            'payload' => $this->getFrontMetaPayload(false),
        ];
    }

    /**
     * Indica si la sesión actual tiene activas las reglas SciELO (specific-use = scielo / sps-1.9).
     *
     * @return bool
     */
    public function isScieloEnabled()
    {
        $specificUse = $this->getMarkedData('specific-use');
        if ($specificUse !== null) {
            return $specificUse === 'scielo';
        }

        $xmlPath = $this->getXmlPath();
        if ($xmlPath && file_exists($xmlPath)) {
            $jats = new JATSFront(null, $xmlPath);
            return $jats->specificUse === 'scielo';
        }

        return false;
    }

    /**
     * Devuelve los datos de autores de OJS, el catálogo de filiaciones actual (o autodetectado)
     * y el catálogo de países ISO para el paso de "Autores y filiaciones" del asistente.
     *
     * @return array
     */
    public function getAffiliationsPayload()
    {
        $publication = $this->submission ? $this->submission->getCurrentPublication() : null;
        $authors = $this->submission ? $this->submission->getAuthors() : [];
        $primaryContactId = $publication ? $publication->getData('primaryContactId') : null;

        $savedRaw = $publication ? $publication->getData('jatsAffiliations') : null;
        $saved = JatsAffiliations::parse($savedRaw);
        $source = 'ojs_publication';

        if ($saved === null) {
            $markedFallback = JatsAffiliations::parse($this->getMarkedData('jatsAffiliations'));
            if ($markedFallback !== null) {
                $saved = $markedFallback;
                $source = 'marked_data';
            } else {
                $source = 'auto';
            }
        }

        $resolved = JatsAffiliations::resolveForAuthors($saved, $authors, $primaryContactId);

        $authorsPayload = [];
        $primaryIdStr = ($primaryContactId !== null && $primaryContactId !== '') ? (string) $primaryContactId : null;
        foreach ($authors as $idx => $author) {
            $info = JatsAffiliations::extractAuthorInfo($author, $idx);
            $authorsPayload[] = [
                'id' => $info['id'],
                'givenName' => $info['givenName'],
                'familyName' => $info['familyName'],
                'email' => $info['email'],
                'orcid' => $info['orcid'],
                'ojsAffiliation' => $info['affiliation'],
                'ojsCountryCode' => $info['countryCode'],
                'ojsCountryName' => $info['countryName'],
                'isPrimaryContact' => ($primaryIdStr !== null && $info['id'] === $primaryIdStr),
            ];
        }

        return [
            'source' => $source,
            'scieloEnabled' => $this->isScieloEnabled(),
            'primaryContactId' => $primaryIdStr,
            'submissionLocale' => $this->submission ? $this->submission->getLocale() : 'en_US',
            'authors' => $authorsPayload,
            'data' => $resolved,
            'countries' => JatsAffiliations::getCountryOptions(),
        ];
    }

    /**
     * Guarda el catálogo de filiaciones y autores de correspondencia en la Publication de OJS
     * (y copia en marked_data.json), regenera <front> en article.xml y, opcionalmente,
     * sincroniza el campo de afiliación plano en los autores nativos de OJS.
     *
     * @param array $payload
     * @param bool $syncToOjsAuthors
     * @return array
     */
    public function saveAffiliations(array $payload, $syncToOjsAuthors = false)
    {
        if (!$this->submission) {
            throw new Exception('No submission loaded.');
        }

        $publication = $this->submission->getCurrentPublication();
        if (!$publication) {
            throw new Exception('No current publication found.');
        }

        $authors = $this->submission->getAuthors();
        $validAuthorIds = [];
        foreach ($authors as $idx => $author) {
            $info = JatsAffiliations::extractAuthorInfo($author, $idx);
            $validAuthorIds[] = $info['id'];
        }

        $normalized = JatsAffiliations::normalize($payload, $validAuthorIds);
        if (!array_key_exists('correspondingAuthorIds', $normalized)) {
            $normalized['correspondingAuthorIds'] = [];
        }

        // Persistir en Publication (publication_settings)
        $encoded = JatsAffiliations::encode($normalized);
        $publicationParams = ['jatsAffiliations' => $encoded];

        if ($syncToOjsAuthors && !empty($normalized['correspondingAuthorIds'])) {
            $currentPrimary = (string) $publication->getData('primaryContactId');
            if (!in_array($currentPrimary, $normalized['correspondingAuthorIds'], true)) {
                $publicationParams['primaryContactId'] = (int) $normalized['correspondingAuthorIds'][0];
            }
        }

        $publicationService = Services::get('publication');
        $publication = $publicationService->edit($publication, $publicationParams, $this->request);

        // Respaldo portable dentro del workdir / .mark.zip
        $this->updateMarkedData(['jatsAffiliations' => $normalized]);

        // Sincronización opcional con el campo nativo `affiliation` de los autores de OJS
        $syncedAuthors = 0;
        if ($syncToOjsAuthors) {
            $authorService = Services::get('author');
            $locale = $this->getArticleLocale();
            foreach ($authors as $author) {
                $aid = (string) $author->getId();
                $plainAff = JatsAffiliations::formatAuthorPlainAffiliation($aid, $normalized, '; ');

                $affByLocale = $author->getAffiliation(null);
                if (!is_array($affByLocale)) {
                    $affByLocale = [];
                }
                $affByLocale[$locale] = $plainAff;

                $authorParams = ['affiliation' => $affByLocale];
                $currentCountry = trim((string) $author->getData('country'));
                if ($currentCountry === '') {
                    $firstCountry = JatsAffiliations::getFirstAuthorCountryCode($aid, $normalized);
                    if ($firstCountry !== '') {
                        $authorParams['country'] = $firstCountry;
                    }
                }

                $authorService->edit($author, $authorParams, $this->request);
                $syncedAuthors++;
            }
        }

        // Recargar submission con los cambios persistidos y regenerar <front> al vuelo
        $this->submission = Services::get('submission')->get($this->submission->getId());
        $this->refreshFront();

        return [
            'status' => 'ok',
            'syncedToOjs' => (bool) $syncToOjsAuthors,
            'syncedAuthors' => $syncedAuthors,
            'payload' => $this->getAffiliationsPayload(),
        ];
    }

    public function startWizard($citations = null)
    {
        $workdir = $_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'];

        $wizardI18nKeys = [
            'confirmUnvalidated',
            'confirmCancel',
            'noFieldsToAdd',
            'figureNoTitle',
            'noTitleSuffix',
            'untitled',
            'deleteRef',
            'newAuthorAdded',
            'insertAfter',
            'insertBefore',
            'deleteReference',
            'addAuthor',
            'addField',
            'copyToClipboard',
            'copied',
            'saveSuccess',
            'errorLoading',
            'loadingDocument',
            'syncOjsConfirm',
            'syncOjsSuccess',
            'affSaveSuccess',
            'affSaveError',
            'affOriginalLabel',
            'affOriginalPlaceholder',
            'affCountryLabel',
            'affCountryNone',
            'affScieloToggle',
            'affOrgname',
            'affOrgdiv1',
            'affOrgdiv2',
            'affCity',
            'affState',
            'affUnassigned',
            'affAuthorsCount',
            'affNoAffiliations',
            'affNoAuthors',
            'affCorresponding',
            'affPrimaryOjs',
            'affCorrespNotePlaceholder',
            'affMoveUp',
            'affMoveDown',
            'affDelete',
            'affDeleteConfirm',
            'affOjsOriginalHint',
            'articleLocaleUpdated',
            'articleLocaleError',
            'tableGroup',
            'ungroup',
            'figuresSection',
            'tablesSection',
            'figureLabel',
            'tableLabel',
            'titleLabel',
            'noteLabel',
            'attribLabel',
            'appendixToggle',
            'appendixToggleHint',
            'appendicesHeading',
            'tocOptions',
            'tocHideSection',
            'tocShowSection',
            'tocMarkAppendix',
            'tocUnmarkAppendix',
            'frontMetaSaveSuccess',
            'frontMetaSaveError',
            'frontMetaSyncOjsConfirm',
            'frontMetaSyncOjsSuccess',
            'frontMetaReloadOjsConfirm',
            'frontMetaReloadOjsSuccess',
            'frontMetaLangProgress',
            'frontMetaKeywordsHint',
            'frontMetaFieldLanguage',
            'frontMetaCoverPreview',
            'fmXmlOnlyBadge',
            'fmXmlOnlyTooltip',
            'fmRichBold',
            'fmRichItalic',
            'fmRichSup',
            'fmRichSub',
            'fmRichLink',
            'fmRichUnlink',
            'fmRichLinkPlaceholder',
            'fmRichLinkApply',
            'fmRichLinkCancel',
            'fmRichLinkInvalid',
            'editXml',
            'uploadDocXmlPatchesWarning',
            'invalidXmlPatchesBanner',
            'invalidXmlPatchesOpenEditor',
            'xmlEditorUnsavedConfirm',
            'xmlEditorClose',
        ];
        $wizardI18n = [];
        foreach ($wizardI18nKeys as $i18nKey) {
            $wizardI18n[$i18nKey] = __('plugins.generic.jatsWizard.wizard.' . $i18nKey);
        }
        $wizardI18nJson = json_encode(
            $wizardI18n,
            JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_INVALID_UTF8_SUBSTITUTE
        );

        $templateMgr = TemplateManager::getManager($this->request);
        $templateMgr->assign([
            'markedDataName' => $this->getMarkedData('name'),
            'markedDataVersion' => $this->getMarkedData('version'),
            'engineBaseUrl' => $_SESSION['jatsWizardStates'][$this->wizardToken]['engineBaseUrl'],
            'assetsUrl' => JATSWIZARD_ASSETS_URL,
            'hasCitations' => !empty($citations),
            'errorMsg' => $GLOBALS['JATS_ERROR'] ?? null,
            'wizardI18nJson' => $wizardI18nJson !== false ? $wizardI18nJson : '{}',
            'supportedLocales' => $this->getSupportedLocales(),
            'articleLocale' => $this->getArticleLocale(),
        ]);

        if (!file_exists($workdir . '/article.xml')) {
            $GLOBALS['JATS_CITATIONS'] = $citations;
            $templateMgr->display($this->plugin->getTemplateResource('start.tpl'));
        } else {
            $templateMgr->display($this->plugin->getTemplateResource('wizard.tpl'));
        }
    }
    public function preview()
    {
        $templateMgr = TemplateManager::getManager($this->request);
        $templateMgr->assign([
            'engineBaseUrl' => $_SESSION['jatsWizardStates'][$this->wizardToken]['engineBaseUrl'],
            'assetsUrl' => JATSWIZARD_ASSETS_URL,
        ]);
        $templateMgr->display($this->plugin->getTemplateResource('visor.tpl'));
    }

    /**
     * Devuelve el diccionario de traducciones i18n para el editor visual XML-JATS.
     *
     * @return array
     */
    public static function getXmlEditorI18n()
    {
        $i18nKeys = [
            'title',
            'save',
            'saving',
            'savingDirect',
            'reset',
            'resetConfirm',
            'close',
            'unsavedChangesConfirm',
            'tabFront',
            'tabBody',
            'tabBack',
            'tabHistory',
            'emptyPlaceholder',
            'menuAttributes',
            'menuNoAttributes',
            'menuAddAttribute',
            'menuAttrName',
            'menuAttrValue',
            'menuAttrAddBtn',
            'menuAttrApplyBtn',
            'menuAttrDeleteTitle',
            'menuDeleteElement',
            'menuDeleteConfirm',
            'insertTitle',
            'insertSelectTag',
            'insertNoAllowedTags',
            'insertInitialAttrs',
            'insertCreateBtn',
            'insertCancelBtn',
            'insertHereTitle',
            'wysiwygBold',
            'wysiwygItalic',
            'wysiwygUnderline',
            'wysiwygSup',
            'wysiwygSub',
            'wysiwygMonospace',
            'wysiwygDone',
            'historyEmpty',
            'historyStatusApplied',
            'historyStatusInvalid',
            'historyStatusPending',
            'historyDeletePatch',
            'historyLocate',
            'historyOpEditContent',
            'historyOpEditAttrs',
            'historyOpInsert',
            'historyOpDelete',
            'historyReasonXpathNotFound',
            'historyReasonMultipleNodes',
            'historyReasonTagMismatch',
            'historyReasonContentChanged',
            'historyReasonAttrsChanged',
            'historyReasonPositionOutOfRange',
            'historyReasonInvalidXml',
            'historyReasonInvalidTag',
            'saveSuccess',
            'saveDirectSuccess',
            'saveWithInvalidWarning',
            'saveError',
            'resetSuccess',
            'resetError',
            'loading',
            'reconverting',
            'mathAtomicLabel',
            'tableVisualHint',
            'pendingChangesBadge',
            'standardJats11',
            'standardScielo',
            'noSectionContent',
            'collapseElement',
            'expandElement',
            'collapseAll',
            'expandAll',
            'collapsedElementsCount',
        ];
        $i18n = [];
        foreach ($i18nKeys as $key) {
            $i18n[$key] = __('plugins.generic.jatsWizard.xmlEditor.' . $key);
        }
        return $i18n;
    }

    /**
     * Renderiza la vista del editor visual WYSIWYG de XML-JATS.
     */
    public function xmlEditor()
    {
        $i18nJson = json_encode(
            self::getXmlEditorI18n(),
            JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_INVALID_UTF8_SUBSTITUTE
        );

        $templateMgr = TemplateManager::getManager($this->request);
        $templateMgr->assign([
            'engineBaseUrl' => $_SESSION['jatsWizardStates'][$this->wizardToken]['engineBaseUrl'],
            'assetsUrl' => JATSWIZARD_ASSETS_URL,
            'scieloEnabled' => $this->isScieloEnabled(),
            'directMode' => false,
            'directFileName' => '',
            'dataUrl' => '',
            'saveUrl' => '',
            'imageBaseUrl' => '',
            'csrfToken' => '',
            'returnUrl' => '',
            'xmlEditorI18nJson' => $i18nJson !== false ? $i18nJson : '{}',
        ]);
        $templateMgr->display($this->plugin->getTemplateResource('xml_editor.tpl'));
    }

    /**
     * Devuelve el payload inicial para el editor visual XML-JATS.
     *
     * @return array
     */
    public function getXmlEditorPayload()
    {
        $xmlPath = $this->getXmlPath();
        $xmlContent = ($xmlPath && file_exists($xmlPath)) ? file_get_contents($xmlPath) : '';
        if ($xmlContent === false) {
            $xmlContent = '';
        }
        $marked = $this->getMarkedData();
        $patches = (isset($marked['xmlPatches']) && is_array($marked['xmlPatches']))
            ? array_values($marked['xmlPatches'])
            : [];

        return [
            'xml' => $xmlContent,
            'xmlPatches' => $patches,
            'xmlPatchesSummary' => isset($marked['xmlPatchesSummary']) ? $marked['xmlPatchesSummary'] : null,
            'scieloEnabled' => $this->isScieloEnabled(),
            'imageBaseUrl' => $_SESSION['jatsWizardStates'][$this->wizardToken]['engineBaseUrl'] . '&op=img&img=',
            'articleLocale' => $this->getArticleLocale(),
        ];
    }

    /**
     * Guarda el catálogo de parches XML en marked_data.json y dispara una reconversión
     * completa contra el pipeline para validar y aplicar los parches (Opción B).
     *
     * @param array $patches
     * @return array
     */
    public function saveXmlPatches(array $patches)
    {
        $normalized = [];
        foreach ($patches as $patch) {
            if (is_array($patch) && !empty($patch['op'])) {
                $normalized[] = $patch;
            }
        }

        $this->updateMarkedData(['xmlPatches' => $normalized]);
        $workdir = $this->getWorkdir();
        if (empty($normalized) && file_exists($workdir . '/src/xml_patches.json')) {
            @unlink($workdir . '/src/xml_patches.json');
        }

        if (file_exists($this->getDocxPath())) {
            $this->convert();
        } else {
            // Fallback si no existiera DOCX original en la sesión
            $xmlPath = $this->getXmlPath();
            if ($xmlPath && file_exists($xmlPath)) {
                $dom = new DOMDocument('1.0', 'UTF-8');
                $dom->preserveWhiteSpace = false;
                $dom->formatOutput = true;
                if ($dom->load($xmlPath)) {
                    $applier = new JatsXmlPatchApplier();
                    $report = $applier->apply($dom, $normalized);
                    $dom->save($xmlPath);
                    $this->updateMarkedData([
                        'xmlPatches' => $report['patches'],
                        'xmlPatchesSummary' => [
                            'total' => $report['total'],
                            'applied' => $report['applied'],
                            'invalid' => $report['invalid'],
                            'updatedAt' => gmdate('c'),
                        ],
                    ]);
                    $this->clearPublications();
                }
            }
        }

        return [
            'status' => 'ok',
            'payload' => $this->getXmlEditorPayload(),
        ];
    }

    /**
     * Elimina todas las personalizaciones XML y reconvierte limpio desde el DOCX.
     *
     * @return array
     */
    public function resetXmlPatches()
    {
        $workdir = $this->getWorkdir();
        if (file_exists($workdir . '/src/xml_patches.json')) {
            @unlink($workdir . '/src/xml_patches.json');
        }
        $this->updateMarkedData([
            'xmlPatches' => [],
            'xmlPatchesSummary' => [
                'total' => 0,
                'applied' => 0,
                'invalid' => 0,
                'updatedAt' => gmdate('c'),
            ],
        ]);
        if (file_exists($this->getDocxPath())) {
            $this->convert();
        }

        return [
            'status' => 'ok',
            'payload' => $this->getXmlEditorPayload(),
        ];
    }
    /**
     * Ejecuta docxtojats
     */
    public function convert($textCitations = null, $debug = false)
    {

        $this->generateFromXml();
        $this->clearPublications();
        $workdir = $_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'];
        $marked = $this->getMarkedData();
        $opts = $marked['opts'];

        $secs = (array) $marked['secs'];

        $options = [];

        if (!empty($textCitations)) {
            $citationsFile = $workdir . '/src/citations.ref';

            file_put_contents($citationsFile, $textCitations);
            $options['bibliographyFile'] = $citationsFile;
            unset($marked['csl']);
        } else if (!empty($marked['csl'])) {
            $cslPath = $workdir . '/src/csl.json';
            file_put_contents($cslPath, json_encode($marked['csl'], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
            $options['bibliographyFile'] = $cslPath;
        }

        $options['normalize'] = !empty($opts['normalize']);
        $options['rasterizeGraphics'] = !empty($opts['rasterizeGraphics']);
        $options['automarkStyle'] = $opts['automarkStyle'] ?? null;
        $options['automarkSetMixedCitations'] = !empty($opts['automarkSetMixedCitations']);
        $options['automarkSetFiguresTitles'] = !empty($opts['automarkSetFiguresTitles']);
        $options['automarkSetTablesTitles'] = !empty($opts['automarkSetTablesTitles']);
        // Deprecated option: always force false (including legacy .mark.zip sessions); Lens injects visual links at render time
        $options['automarkSetTitlesReferences'] = false;
        $options['frontXmlFile'] = $workdir . '/src/front.xml';
        $appendixSecs = (array) ($marked['appendixSecs'] ?? []);
        $appendixSecIds = array_values(array_unique(array_filter(array_map('trim', array_keys($appendixSecs)), function ($id) {
            return $id !== '';
        })));
        // Exclude any section currently marked for removal
        if (!empty($secs)) {
            $removedIds = array_flip(array_keys($secs));
            $appendixSecIds = array_values(array_filter($appendixSecIds, function ($id) use ($removedIds) {
                return !isset($removedIds[$id]);
            }));
        }
        if (!empty($appendixSecIds)) {
            $options['appendixSections'] = $appendixSecIds;
        }
        $ungroupedTableGroups = array_values(array_unique(array_filter(array_map('trim', (array) ($marked['ungroupedTableGroups'] ?? [])), function ($id) {
            return $id !== '';
        })));
        if (!empty($ungroupedTableGroups)) {
            $options['ungroupTables'] = $ungroupedTableGroups;
        }

        $xmlPatches = (isset($marked['xmlPatches']) && is_array($marked['xmlPatches'])) ? array_values($marked['xmlPatches']) : [];
        $xmlPatchesPath = $workdir . '/src/xml_patches.json';
        if (!empty($xmlPatches)) {
            file_put_contents($xmlPatchesPath, json_encode($xmlPatches, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
            $options['xmlPatchesFile'] = $xmlPatchesPath;
        } elseif (file_exists($xmlPatchesPath)) {
            @unlink($xmlPatchesPath);
        }
        $reportPath = $workdir . '/xml_patches_report.json';
        if (file_exists($reportPath)) {
            @unlink($reportPath);
        }

        try {
            $this->apiClient->convertDocToJats($this->getDocxPath(), $workdir, $options);
        } catch (Exception $e) {
            JatsWizardPlugin::log('ERROR', 'Error from PipelineApiClient in convert()', ['error' => $e->getMessage()]);
            throw new Exception("Error en la conversión: " . $e->getMessage());
        }

        if (file_exists($reportPath)) {
            $reportRaw = @file_get_contents($reportPath);
            $reportData = is_string($reportRaw) ? json_decode($reportRaw, true) : null;
            if (is_array($reportData) && isset($reportData['patches']) && is_array($reportData['patches'])) {
                $this->updateMarkedData([
                    'xmlPatches' => $reportData['patches'],
                    'xmlPatchesSummary' => [
                        'total' => (int) ($reportData['total'] ?? count($reportData['patches'])),
                        'applied' => (int) ($reportData['applied'] ?? 0),
                        'invalid' => (int) ($reportData['invalid'] ?? 0),
                        'updatedAt' => gmdate('c'),
                    ],
                ]);
            }
            @unlink($reportPath);
        } elseif (empty($xmlPatches)) {
            $this->updateMarkedData([
                'xmlPatchesSummary' => [
                    'total' => 0,
                    'applied' => 0,
                    'invalid' => 0,
                    'updatedAt' => gmdate('c'),
                ],
            ]);
        }
        try {

            if (!empty($textCitations)) {
                if (file_exists($workdir . '/article.json')) {
                    $csl = json_decode(file_get_contents($workdir . '/article.json'), true);
                    //unlink($workdir . '/article.json');
                    $this->updateMarkedData(['csl' => $csl]);
                } else {
                    JatsWizardPlugin::log('ERROR', 'Error generating bibliographic references', ['cmdline' => $cmdline]);
                    throw new Exception("Error al generar referencias bibliográficas");
                }
            } else if (file_exists($workdir . '/article.json')) {
                $csl = json_decode(file_get_contents($workdir . '/article.json'), true);
                if (is_array($csl)) {
                    $this->updateMarkedData(['csl' => $csl]);
                    file_put_contents($workdir . '/src/csl.json', json_encode($csl, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
                }
            }
            if (file_exists($workdir . '/article.xml')) {
                $xml = file_get_contents($workdir . '/article.xml');
                $xml = str_replace(" & ", " &amp; ", $xml);
                file_put_contents($workdir . '/article.xml', $xml);
                $jats = new JATSFront($this->getMarkedData('specific-use'), $workdir . '/article.xml');
                $jats->ensureArticleAttributes($this->submission, $this->getArticleLocale());
                $jats->adjustSpecificUse();
                if (!empty($secs)) {
                    $xpath = new DOMXPath($jats);
                    $newSecs = [];
                    foreach ($secs as $oldId => $oldTitle) {
                        $matched = false;
                        $nodes = $xpath->query("//sec");
                        foreach ($nodes as $node) {
                            $titleNode = $xpath->query("./title", $node)->item(0);
                            if ($titleNode && trim($titleNode->textContent) === trim((string) $oldTitle)) {
                                $newId = $node->getAttribute('id');
                                if ($newId) {
                                    $newSecs[$newId] = $oldTitle;
                                    $matched = true;
                                    break;
                                }
                            }
                        }
                        if (!$matched) {
                            $newSecs[$oldId] = $oldTitle;
                        }
                    }
                    $secs = $newSecs;
                    $this->updateMarkedData(['secs' => $secs]);
                    $jats->removeSections(array_keys($secs));
                }

                if (!empty($appendixSecs)) {
                    $xpath = new DOMXPath($jats);
                    $remappedAppendices = [];
                    $needsLocalMove = [];
                    foreach ($appendixSecs as $oldId => $oldTitle) {
                        // If the section is still inside <body> under a different ID (e.g. after uploading a revised DOCX),
                        // re-match by title so it gets converted to <app> cleanly.
                        $bodyNodes = $xpath->query("//body/sec");
                        $matchedId = null;
                        foreach ($bodyNodes as $node) {
                            $titleNode = $xpath->query("./title", $node)->item(0);
                            if ($titleNode && trim($titleNode->textContent) === trim((string) $oldTitle)) {
                                $candidateId = $node->getAttribute('id');
                                if ($candidateId) {
                                    $matchedId = $candidateId;
                                    break;
                                }
                            }
                        }
                        if ($matchedId !== null) {
                            $remappedAppendices[$matchedId] = $oldTitle;
                            $needsLocalMove[] = $matchedId;
                        } else {
                            $remappedAppendices[$oldId] = $oldTitle;
                        }
                    }
                    if ($remappedAppendices !== $appendixSecs) {
                        $this->updateMarkedData(['appendixSecs' => $remappedAppendices]);
                    }
                    if (!empty($needsLocalMove)) {
                        $jats->moveSectionsToAppendices($needsLocalMove, $this->isScieloEnabled());
                    }
                }

                $renamedSecs = array_filter((array) ($marked['renamedSecs'] ?? []), function ($title) {
                    return trim((string) $title) !== '';
                });
                if (!empty($renamedSecs)) {
                    $jats->renameSections($renamedSecs, $this->isScieloEnabled());
                }

                $hiddenFiguresTables = $marked['hiddenFiguresTables'] ?? [];
                if (!empty($hiddenFiguresTables)) {
                    $jats->removeFiguresTables(array_keys($hiddenFiguresTables));
                }

                $renamedFiguresTables = array_filter((array) ($marked['renamedFiguresTables'] ?? []), function ($title) {
                    return trim((string) $title) !== '';
                });
                if (!empty($renamedFiguresTables)) {
                    $jats->renameFiguresTables($renamedFiguresTables);
                }

                $editedFiguresTablesNotes = array_filter((array) ($marked['editedFiguresTablesNotes'] ?? []), function ($note) {
                    return trim((string) $note) !== '';
                });
                if (!empty($editedFiguresTablesNotes)) {
                    $jats->updateFiguresTablesNotes($editedFiguresTablesNotes);
                }

                $editedFiguresTablesAttribs = array_filter((array) ($marked['editedFiguresTablesAttribs'] ?? []), function ($attrib) {
                    return trim((string) $attrib) !== '';
                });
                if (!empty($editedFiguresTablesAttribs)) {
                    $jats->updateFiguresTablesAttribs($editedFiguresTablesAttribs);
                }
                $jats->removeEmptyNodes();
                $xml = $jats->saveXML();
                file_put_contents($workdir . '/article.xml', $xml);
                //echo $xml;exit;
                return $xml;
            } else {
                throw new Exception("Error al generar JATS XML");
            }
        } catch (Exception $e) {
            JatsWizardPlugin::log('ERROR', 'Exception formatting output', ['error' => $e->getMessage(), 'trace' => $e->getTraceAsString()]);
            throw new Exception("Error al formatear la respuesta del motor: " . $e->getMessage());
        }
    }
    public function updateMarkedData($data)
    {
        $current = $this->getMarkedData();
        foreach ($data as $k => $v) {
            $current[$k] = $v;
        }
        file_put_contents(
            $_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'] . '/src/marked_data.json',
            json_encode($current, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE)
        );
    }

    public function uploadDoc($file)
    {
        $workdir = $_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'];
        $name = basename($file['name']);
        move_uploaded_file($file['tmp_name'], $workdir . '/src/article.docx');
        $data = $this->getMarkedData();
        $data['version'] += 1;

        if (isset($data['renamedSecs']) && is_array($data['renamedSecs'])) {
            $data['renamedSecs'] = array_filter($data['renamedSecs'], function ($title) {
                return trim((string) $title) !== '';
            });
        }
        if (isset($data['renamedFiguresTables']) && is_array($data['renamedFiguresTables'])) {
            $data['renamedFiguresTables'] = array_filter($data['renamedFiguresTables'], function ($title) {
                return trim((string) $title) !== '';
            });
        }

        $this->updateMarkedData($data);
    }

    public function zipWorkdir()
    {
        // Zip all content of $_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'];
        $work = $_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'];

        if (empty($work) || !is_dir($work)) {
            throw new Exception("El directorio de trabajo no existe.");
        }

        $zipPath = sys_get_temp_dir() . '/' . basename($work) . '.zip';
        if (file_exists($zipPath)) {
            @unlink($zipPath);
        }

        // Add all files of workdir to zip respecting structure of dirs
        $zip = new ZipArchive();
        if ($zip->open($zipPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            throw new Exception("No se pudo crear ZIP de sesión");
        }
        $files = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($work, RecursiveDirectoryIterator::SKIP_DOTS),
            RecursiveIteratorIterator::LEAVES_ONLY
        );
        foreach ($files as $name => $file) {
            if (!$file->isDir()) {
                $filePath = $file->getRealPath();
                $relativePath = str_replace('\\', '/', substr($filePath, strlen($work) + 1));
                $zip->addFile($filePath, $relativePath);
            }
        }
        if (!$zip->close()) {
            throw new Exception("Error al cerrar y guardar el archivo ZIP de sesión.");
        }
        return $zipPath;
    }

    public function cleanCslData()
    {
        $marked = $this->getMarkedData();
        unset($marked['csl']);
        $this->updateMarkedData(['csl' => []]);
        $workdir = $this->getWorkdir();
        if (file_exists($workdir . '/src/csl.json')) {
            @unlink($workdir . '/src/csl.json');
        }
    }

    public function getWorkdir()
    {
        return $_SESSION['jatsWizardStates'][$this->wizardToken]['workdir'];
    }


    /**
     * Renderiza template .tpl
     */
    public function render($template, $vars = array())
    {
        $templateMgr = TemplateManager::getManager(Application::get()->getRequest());
        foreach ($vars as $k => $v) {
            $templateMgr->assign($k, $v);
        }
        return $templateMgr->fetch($template);
    }

    public function clean()
    {

        $this->clearWorkdir();
        unset($_SESSION['jatsWizardStates'][$this->wizardToken]);
        //echo "<pre>";print_r($_SESSION['jatsWizardStates'][$this->wizardToken]);echo "</pre>";exit;
    }
}
