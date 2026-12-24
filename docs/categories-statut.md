# Statut des catégories caisse

Page « Catégories Caisse », colonne « Statut » : pastille cliquable, comme dans le tableau des produits.

- Deux statuts : « Disponible » et « Retiré du menu ». L'API stocke un booléen (`productcateg.available`) : il n'existe pas de « hors stock » ni d'« indisponible » pour une catégorie.
- Retirer une catégorie la sort du menu avec tous ses produits : caisse, ScanNOrder, borne, et Uber Eats / Deliveroo à la prochaine publication. Il n'y a pas de réglage par canal.
- Le statut propre des produits n'est pas modifié : remettre la catégorie au menu rétablit la situation d'avant. Le tableau des produits continue donc d'afficher leur statut individuel.
- Appel : `PATCH /menu/products/categories/{id}/availability`, corps `{ "status": "true" | "false" }`. Lecture : champ `available` de `GET /menu/products`.

Code : `CategoryStatusPill.tsx`, `CategoriesTable.tsx`, `useCategoryData.ts` (`updateCategoryAvailability`).
