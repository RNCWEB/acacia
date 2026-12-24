-- Mesclar somente os grupos demonstrativos do catálogo inicial.
-- Preserva produtos, fotos, setores, preços, eventos e categorias da cliente.
UPDATE categories SET name='Buquês', pos=3
WHERE id='7867a77f-c5e0-490c-8e6a-e5e971a23b54' AND name='Buquês de Carinho'
AND NOT EXISTS (SELECT 1 FROM categories WHERE name='Buquês');

UPDATE products SET category=(SELECT id FROM categories WHERE name='Buquês')
WHERE id IN (
  '0c0bbd1f-a254-47a8-9168-1846ed0a2a56',
  '1439a836-427a-4071-aa97-60a6713d8a3f',
  '14598b61-d9a6-4d85-8680-81da51d3c84b',
  '2e0a32e4-f3b2-4f27-bd4d-58b78adab40e',
  '317b3bef-cd1e-4dc5-a60f-8a622c0da62d',
  '36a0fba0-7de5-4271-823c-754fdfa10ea2',
  '3a56bba6-f703-49d0-867c-ac5e8401349f',
  '49b48437-a9b9-4b52-a7b2-87fb8c2825ea',
  '52b0c489-d6cb-482b-bcce-7b1540d594e1',
  '6514e2fd-bd8c-408b-91b6-c7cea2f9a727',
  '6ce73f14-e7f4-4576-b8d7-51efcb359ff9',
  '898d24eb-0d0c-4aca-941f-91828253a883',
  '8dd55908-9714-4a79-938a-2fa8e6f1fc17',
  '98961973-9ef1-40d0-b1fd-e91655eee5eb',
  'a17ea33b-b52c-491b-9a33-be4e98035e45',
  'a8c8e71e-13be-4463-b394-bee02a3ab28a',
  'aff26d32-7f79-4d85-b135-4dcf0bc9c6f4',
  'b0bb55f8-99aa-4f93-93c6-d4d0b57a15c7',
  'b3a24260-e050-406c-9640-daa2cf319442',
  'b816ae79-ebb8-4a62-97e6-11d779f63afa',
  'b8bc853d-f771-44f6-94ad-cec7e0044f84',
  'b966efc0-d5a0-4261-9cb0-00ba633a38e7',
  'bc7fb2d4-9fb2-4f61-a9ac-d6ca7a171c60',
  'c404ab34-1c33-4510-bee4-6d7a6335f21f',
  'ca0daf52-55c1-4a49-9137-62bcb5e3affb',
  'd75618b8-f2db-4f51-9f36-55e28c2cbab9',
  'e8cdce38-efea-44f6-ac33-ebb561ab923d',
  'ef8b4564-7e03-456c-b29e-9b4f6630eae3',
  'f787cfb7-cdcf-426c-b6bf-f09830e4345c',
  'ff9ca23e-27cc-44c6-9a07-3a602344b2e6'
)
AND category IN (SELECT id FROM categories WHERE (id='5aa0c9b5-ebee-45a4-ab30-eebe9d9a8ae1' AND name='Rosas e Girassóis') OR
  (id='8ce48f5c-d72b-4f49-ac77-dcbd68237a0a' AND name='Pequenos Encantos') OR
  (id='4d7b2584-b385-4ae8-b16b-dfcba9b7af60' AND name='Grandes Buquês') OR
  (id='f66eaab1-5725-4b51-a2af-ef98e88dffe7' AND name='Gestos de Carinho') OR
  (id='30c44e88-0a50-4b5f-8bc2-80c84f134e74' AND name='Flores Avulsas') OR
  (id='5a44e1fc-d566-4371-9020-897d1703827a' AND name='Jardim Romântico'))
AND EXISTS (SELECT 1 FROM categories WHERE name='Buquês');

-- Só remove categorias demonstrativas que ficaram vazias.
DELETE FROM categories
WHERE ((id='5aa0c9b5-ebee-45a4-ab30-eebe9d9a8ae1' AND name='Rosas e Girassóis') OR
  (id='8ce48f5c-d72b-4f49-ac77-dcbd68237a0a' AND name='Pequenos Encantos') OR
  (id='4d7b2584-b385-4ae8-b16b-dfcba9b7af60' AND name='Grandes Buquês') OR
  (id='f66eaab1-5725-4b51-a2af-ef98e88dffe7' AND name='Gestos de Carinho') OR
  (id='30c44e88-0a50-4b5f-8bc2-80c84f134e74' AND name='Flores Avulsas') OR
  (id='5a44e1fc-d566-4371-9020-897d1703827a' AND name='Jardim Romântico'))
AND NOT EXISTS (SELECT 1 FROM products WHERE category=categories.id);
