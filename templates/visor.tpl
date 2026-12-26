<!DOCTYPE html>
<html xmlns:mml="https://www.w3.org/1998/Math/MathML">
  <head>
    <meta charset="UTF-8">
    <title>{translate key="plugins.generic.jatsWizard.visor.title"}</title>
    <link href='https://fonts.googleapis.com/css?family=Source+Sans+Pro:400,600,400italic,600italic' rel='stylesheet' type='text/css'>
    
    <link rel="stylesheet" type="text/css" media="all" href="https://maxcdn.bootstrapcdn.com/font-awesome/4.2.0/css/font-awesome.min.css" />
    <link rel="stylesheet" type="text/css" media="all" href="{$assetsUrl}/lens/lens.css?v={$smarty.const.JATSWIZARD_VERSION}" />


    <script src="{$assetsUrl}/js/jquery.min.js?v={$smarty.const.JATSWIZARD_VERSION}"></script>
    <script src="{$assetsUrl}/lens/lens.js?v={$smarty.const.JATSWIZARD_VERSION}"></script>

    <!-- MathJax Configuration -->

  </head>
  <body>
    <script>
      // Información de la conversión y ficheros
      

      $(function() {

      // Create a new Lens app instance
      // --------
      //
      // Injects itself into body

      var app = new window.Lens({
        document_url: '{$engineBaseUrl}&op=xml',
        converterOptions:{
          baseURL: '{$engineBaseUrl}&op=img&img=',
        }
      });

      app.start();
      window.app = app;
      });

    </script>
  </body>
</html>
