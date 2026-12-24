<?php
/**
 * @file classes/PipelineApiClient.inc.php
 *
 * Client for docxtojats-pipeline API
 */

class PipelineApiClient {
    private $baseUrl;

    public function __construct($baseUrl) {
        $this->baseUrl = rtrim($baseUrl, '/');
    }

    /**
     * Call /doc/tojats endpoint
     * @param string $docPath Absolute path to local docx
     * @param string $workdir Directory where to extract the zip response
     * @param array $options Additional options (e.g. normalize, removeSections)
     * @throws Exception
     */
    public function convertDocToJats($docPath, $workdir, $options = []) {
        $url = $this->baseUrl . '/doc/tojats';

        if (!file_exists($docPath)) {
            throw new Exception("Input file does not exist: " . $docPath);
        }

        $ch = curl_init();
        
        $postFields = [
            'doc_to_jats_form[inputFile]' => new CURLFile($docPath, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', basename($docPath))
        ];

        if (!empty($options['frontXmlFile'])) {
            $postFields['doc_to_jats_form[front-file]'] = new CURLFile($options['frontXmlFile'], 'text/xml', basename($options['frontXmlFile']));
        }
        if (!empty($options['bibliographyFile'])) {
            $mime = pathinfo($options['bibliographyFile'], PATHINFO_EXTENSION) === 'json' ? 'application/json' : 'text/plain';
            $postFields['doc_to_jats_form[bibliography-file]'] = new CURLFile($options['bibliographyFile'], $mime, basename($options['bibliographyFile']));
        }
        if (!empty($options['removeSections'])) {
            $postFields['doc_to_jats_form[remove-sections]'] = implode(' ', $options['removeSections']);
        }
        if (!empty($options['appendixSections'])) {
            $postFields['doc_to_jats_form[appendix-sections]'] = implode(' ', $options['appendixSections']);
        }
        if (!empty($options['ungroupTables'])) {
            $postFields['doc_to_jats_form[ungroup-tables]'] = implode(' ', $options['ungroupTables']);
        }
        if (!empty($options['normalize'])) {
            $postFields['doc_to_jats_form[normalize]'] = '1';
        }
        if (!empty($options['rasterizeGraphics'])) {
            $postFields['doc_to_jats_form[rasterize-graphics]'] = '1';
        }
        if (!empty($options['automarkStyle'])) {
            $postFields['doc_to_jats_form[citation-style]'] = $options['automarkStyle'];
        }
        if (!empty($options['automarkSetMixedCitations'])) {
            $postFields['doc_to_jats_form[set-bibliography-mixed-citations]'] = '1';
        }
        if (!empty($options['automarkSetFiguresTitles'])) {
            $postFields['doc_to_jats_form[set-figures-titles]'] = '1';
        }
        if (!empty($options['automarkSetTablesTitles'])) {
            $postFields['doc_to_jats_form[set-tables-titles]'] = '1';
        }
        if (!empty($options['automarkSetTitlesReferences'])) {
            $postFields['doc_to_jats_form[replace-titles-with-references]'] = '1';
        }
        if (!empty($options['xmlPatchesFile']) && file_exists($options['xmlPatchesFile'])) {
            $postFields['doc_to_jats_form[xml-patches-file]'] = new CURLFile($options['xmlPatchesFile'], 'application/json', basename($options['xmlPatchesFile']));
        }

        curl_setopt($ch, CURLOPT_URL, $url);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $postFields);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
        curl_setopt($ch, CURLOPT_HTTPHEADER, ['Accept: application/json, application/zip']);
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
        curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, false);

        JatsWizardPlugin::log('DEBUG', 'PipelineApiClient calling tojats', ['url' => $url, 'file' => $docPath]);

        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $error = curl_error($ch);
        curl_close($ch);

        if ($error) {
            throw new Exception("cURL Error: " . $error);
        }

        if ($httpCode !== 200) {
            $parsed = @json_decode($response, true);
            $msg = $parsed ? ($parsed['errors'] ?? $response) : $response;
            if (is_array($msg)) $msg = json_encode($msg);
            throw new Exception("Pipeline API error ($httpCode): " . $msg);
        }

        $tmpZip = tempnam(sys_get_temp_dir(), 'jats_zip_');
        file_put_contents($tmpZip, $response);

        $zip = new ZipArchive();
        if ($zip->open($tmpZip) === true) {
            $zip->extractTo($workdir);
            $zip->close();
            unlink($tmpZip);
        } else {
            unlink($tmpZip);
            throw new Exception("Failed to open the returned ZIP file from Pipeline");
        }
    }
}
