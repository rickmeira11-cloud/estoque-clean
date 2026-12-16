-- Limites de tamanho e tipo por bucket (antes todos sem limite: aceitavam qualquer arquivo de qualquer tamanho).
-- Levantamento do uso real (codigo do Gestoque e do Poiema Store, e objetos existentes):
--   church-logos      logo da igreja (admin/igrejas, accept image/*)               -> 2 MB, imagens
--   ministry-photos   foto de membro de ministerio (accept image/*)                 -> 10 MB, imagens (foto de celular)
--   product-images    foto de produto do Poiema Store (accept image/*, sem limite no app) -> 10 MB, imagens
--   store-assets      logo da loja (Store: image/*, o proprio app ja limita a 2 MB)  -> 2 MB, imagens
--   store-images      sem uso no codigo e sem objetos                                -> 5 MB, imagens
--   patrimonio-nfe    NF-e do patrimonio (accept image/*, .pdf, .xml)                -> 10 MB, PDF, imagens e XML
--   event-attachments anexos de evento (accept application/pdf, image/*)             -> 10 MB, PDF e imagens
-- Imagens permitidas: jpeg, png, webp, gif. SVG fica de fora de proposito: em bucket publico um SVG com script roda no
-- dominio do storage. HEIC/HEIF tambem (navegador comum nao exibe). Objetos que ja existem nao sao afetados.
-- Os limites valem para novos envios (a API de storage confere). Os maiores objetos de hoje: 520 KB.
--
-- ROLLBACK (todos estavam sem limite):
--   update storage.buckets set file_size_limit = null, allowed_mime_types = null
--   where id in ('church-logos','ministry-photos','product-images','store-assets','store-images','patrimonio-nfe','event-attachments');

update storage.buckets set file_size_limit = 2097152,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'] where id in ('church-logos','store-assets');
update storage.buckets set file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'] where id in ('ministry-photos','product-images');
update storage.buckets set file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'] where id = 'store-images';
update storage.buckets set file_size_limit = 10485760,
  allowed_mime_types = array['application/pdf','image/jpeg','image/png','image/webp','application/xml','text/xml'] where id = 'patrimonio-nfe';
update storage.buckets set file_size_limit = 10485760,
  allowed_mime_types = array['application/pdf','image/jpeg','image/png','image/webp'] where id = 'event-attachments';
