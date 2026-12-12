# Точка Банк (tochka.com) — интернет-эквайринг / платёжные ссылки / СБП: документация для интеграции (Java/Spring Boot)

Дата сбора: 2026-12-12 (по данным публичной документации).  
Способ сбора: чтение через браузер Camoufox (headless) + сохранение текстов/DOM страниц документации.  
Важно: ниже только то, что подтверждено источниками. Если чего-то нет в публичной документации — помечено **«не найдено в публичной документации»**.

## Источники (основные)

- Хаб публичного API (продуктовые ссылки): https://tochka.com/public-api/
- Страница интернет-эквайринга (продукт/подключение/требования к сайту): https://tochka.com/acquiring/internet/
- Страница эквайринга (обзор тарифов/продуктов): https://tochka.com/acquiring/
- Страница СБП для бизнеса (отдельный продукт): https://tochka.com/acquiring/sbp/
- Онлайн-кассы (продукт, для фискализации): https://tochka.com/kkt/online-kassy/
- Статья «Что нужно сделать на сайте для подключения интернет-эквайринга»: https://predprinimatel.ru/articles/site-acquiring/
- Документация developers.tochka.com (API):
  - О сервисе: https://developers.tochka.com/docs/tochka-api/
  - Авторизация OAuth 2.0: https://developers.tochka.com/docs/tochka-api/algoritm-raboty-po-oauth-2.0
  - Авторизация JWT: https://developers.tochka.com/docs/tochka-api/algoritm-raboty-s-jwt-tokenom
  - Как интегрировать API интернет-эквайринга: https://developers.tochka.com/docs/tochka-api/internet-acquiring-integration
  - Платёжные ссылки (описание методов/flow): https://developers.tochka.com/docs/tochka-api/opisanie-metodov/platyozhnye-ssylki
  - Раздел «Работа с платёжными ссылками» (список методов): https://developers.tochka.com/docs/tochka-api/api/rabota-s-platyozhnymi-ssylkami
  - Песочница: https://developers.tochka.com/docs/tochka-api/pesochnica
  - Вебхуки (общие правила): https://developers.tochka.com/docs/tochka-api/opisanie-metodov/vebhuki
  - Webhook payload `acquiringInternetPayment`: https://developers.tochka.com/docs/tochka-api/opisanie-metodov/vebhuki/acquiringInternetPayment
  - Методы (страницы API):
    - Get Retailers: https://developers.tochka.com/docs/tochka-api/api/get-retailers-acquiring-v-1-0-retailers-get
    - Create Payment Operation: https://developers.tochka.com/docs/tochka-api/api/create-payment-operation-acquiring-v-1-0-payments-post
    - Create Payment Operation With Receipt: https://developers.tochka.com/docs/tochka-api/api/create-payment-operation-with-receipt-acquiring-v-1-0-payments-with-receipt-post
    - Get Payment Operation List: https://developers.tochka.com/docs/tochka-api/api/get-payment-operation-list-acquiring-v-1-0-payments-get
    - Get Payment Operation Info: https://developers.tochka.com/docs/tochka-api/api/get-payment-operation-info-acquiring-v-1-0-payments-operation-id-get
    - Capture Payment: https://developers.tochka.com/docs/tochka-api/api/capture-payment-acquiring-v-1-0-payments-operation-id-capture-post
    - Refund Payment Operation: https://developers.tochka.com/docs/tochka-api/api/refund-payment-operation-acquiring-v-1-0-payments-operation-id-refund-post
    - Get Payment Registry: https://developers.tochka.com/docs/tochka-api/api/get-payment-registry-acquiring-v-1-0-registry-get
    - Create Webhook: https://developers.tochka.com/docs/tochka-api/api/create-webhook-webhook-v-1-0-client-id-put
    - Get Webhooks: https://developers.tochka.com/docs/tochka-api/api/get-webhooks-webhook-v-1-0-client-id-get
  - SBP (отдельный сервис QR): https://developers.tochka.com/docs/tochka-api/api/servis-sbp-rabota-s-qr-kodami

> Примечание: часть страниц методов (`Get Payment Operation Info`, `Capture Payment`) рендерит схему динамически; данные извлечены из DOM через браузер (Camoufox). Текстовые/JSON-блоки примеров взяты со страниц документации.

---

## 1) Коротко: что есть у Точки (продукты) и в чём разница

### A. Интернет-эквайринг (карты + СБП + T-Pay + Долями) — платёжные ссылки/оплата на сайте
- Продуктовая страница: https://tochka.com/acquiring/internet/
- Интеграция API: https://developers.tochka.com/docs/tochka-api/internet-acquiring-integration
- Суть: создаёте платёжную ссылку (через API или в интернет-банке/плагине), покупатель оплачивает картой / через СБП / T-Pay / «Долями». Есть двухэтапная оплата (preAuthorization) — **только для карт** (по доке: для СБП двухэтапная оплата не предусмотрена, статус сразу `APPROVED`).
- Способы оплаты в API задаются полем `paymentMode`: `sbp`, `card`, `tinkoff`, `dolyame` (см. Create Payment Operation).
- Комиссии (маркетинг, не API): на странице интернет-эквайринга указано «Ставка при оплате по карте — от 1,5%», «СБП — 0,4 или 0,7%» (https://tochka.com/acquiring/internet/, https://tochka.com/acquiring/).

### B. СБП для бизнеса (приём платежей через СБП, QR/платёжные ссылки в продукте СБП)
- Продуктовая страница: https://tochka.com/acquiring/sbp/
- Отдельный API-сервис для QR-кодов СБП: https://developers.tochka.com/docs/tochka-api/api/servis-sbp-rabota-s-qr-kodami (методы: Get Qr Codes List, Register Qr Code, Get Qr Code, Get Qr Codes Payment Status) + вебхуки `incomingSbpPayment` (см. раздел вебхуков).
- Разница (по публичным страницам):
  - **Интернет-эквайринг** — единый платёжный сценарий/ссылка с выбором способа оплаты (карта/СБП/T-Pay/Долями), API-методы в разделе `acquiring/v1.0/*` (payment links/operations). Подходит для сайта/интернет-магазина.
  - **СБП (как продукт/сервис)** — акцент на оплату по QR/СБП (в т.ч. кассовые/статические/динамические QR через SBP API), комиссии 0,4%/0,7% на странице СБП. Это не то же самое, что «оплата картой»; в эквайринге СБП — один из `paymentMode`.
  - В документации API есть и вебхуки `incomingSbpPayment` (входящие по СБП на счёт/через СБП) и `acquiringInternetPayment` (оплата по платёжной ссылке интернет-эквайринга, в т.ч. когда оплата способом SBP) — это разные события/контексты.

**Не найдено в публичной документации:** единая страница «сравнение продуктов интернет-эквайринг vs платёжные ссылки» как двух разных API-продуктов; фактически в API интернет-эквайринга операции называются «платёжные ссылки/операции».

## 2) Аутентификация, базовые URL, sandbox

### 2.1. Базовые URL (из документации)
- Базовый URL (production, боевой) для API: `https://enter.tochka.com/uapi`
  Источник: https://developers.tochka.com/docs/tochka-api/internet-acquiring-integration («Базовый URL для отправки запросов на продакшене: https://enter.tochka.com/uapi»), а также примеры методов.
- OAuth / Connect endpoints (production):
  - Token: `POST https://enter.tochka.com/connect/token`
  - Consent: `POST https://enter.tochka.com/uapi/v1.0/consents` (пример в OAuth-доке) — внимание: в доке пример с `/uapi/v1.0/consents`; также есть раздел permissions в API.
  - Authorize (redirect для согласия): `https://enter.tochka.com/connect/authorize?...`
  - Introspect: `POST https://enter.tochka.com/connect/introspect`
  Источник: https://developers.tochka.com/docs/tochka-api/algoritm-raboty-po-oauth-2.0
- Sandbox (песочница):
  - Базовый адрес: `https://enter.tochka.com/sandbox/v2`
  - Токен: `sandbox.jwt.token`
  - Заголовок: `Authorization: Bearer sandbox.jwt.token`
  - Особенность: ответы захардкожены; оплата по платёжной ссылке в песочнице недоступна (нет редиректа/реального списания).
  - Тестовые креды: `customerCode=1234567ab`, `accountId=12345810901234567890/044525104`, `merchantId=200000000001097`
  Источник: https://developers.tochka.com/docs/tochka-api/pesochnica

**Не найдено в публичной документации:** отдельный sandbox-host для OAuth/connect (указан только sandbox для API v2) и отдельные sandbox client_id/client_secret. Для OAuth примеры используют `https://enter.tochka.com/connect/*` и тестовые `client_id=test_app`, `client_secret=test_secret` (пример, не «боевые»).

### 2.2. Авторизация (2 режима)

#### Режим 1 — JWT-токен (для собственной интеграции)
Источник: https://developers.tochka.com/docs/tochka-api/algoritm-raboty-s-jwt-tokenom

- Когда использовать: интеграцией пользуетесь только вы (ваш магазин, пользователи платят вам).
- Как получить: в интернет-банке Точка: «Сервисы» → «Интеграции и API» → «Создать JWT-ключ» → задать название, срок доступа, разрешения → подтверждение СМС. Вместе с ключом сохранить `client_id` (нужен для вебхуков).
- Использование: заголовок `Authorization: Bearer <jwt_token>` на каждый запрос.
- Пример (из доки): `GET https://enter.tochka.com/uapi/open-banking/v1.0/accounts` с `Authorization: Bearer <jwt_token>`.
- Срок действия: задаётся при создании; refresh-токена нет. По истечении — перевыпустить вручную (за неделю до истечения появляется задача). При перевыпуске обновляются и JWT, и `client_id` (старые удаляются) — нужно обновить интеграцию и настройки вебхуков.
- Базовый URL на боевом слое: `https://enter.tochka.com/uapi`.

#### Режим 2 — OAuth 2.0 (для платформ/сервисов, действующих от имени других компаний)
Источник: https://developers.tochka.com/docs/tochka-api/algoritm-raboty-po-oauth-2.0

- Когда использовать: пользователи вашей платформы рассчитываются друг с другом и им нужна интеграция с Точка Банком от их имени (с их согласия).
- Результат: `access_token` (+ `refresh_token` в authorization_code flow), передавать в `Authorization: Bearer <access_token>`.

**Шаги/эндпоинты (по доке):**
1. Регистрация приложения → получить `client_id` и `client_secret` (в доке описано как шаг, но UI/конкретный экран выдачи не детализирован на этой странице; в примерах используются `test_app`/`test_secret`).
2. Получение токена приложения (client_credentials) для создания согласия:
   - `POST https://enter.tochka.com/connect/token`
   - Content-Type: `application/x-www-form-urlencoded` (по формату `--data-urlencode`)
   - Параметры: `client_id`, `client_secret`, `grant_type=client_credentials`, `scope=accounts balances customers statements sbp payments acquiring`
   - Пример ответа:
     ```json
     {"token_type":"bearer","access_token":"p6awaKAleytQh6mKc61vXd22YniDerme","expires_in":86400}
     ```
3. Создать согласие (consent):
   - `POST https://enter.tochka.com/uapi/v1.0/consents`
   - Header: `Authorization: Bearer <access_token>`
   - В ответе приходит `consentId` (статус `AwaitingAuthorisation`). (Тело запроса на странице OAuth не приведено; см. раздел permissions/consents в API — страница consent в навигации есть, но детальная публичная страница может быть недоступна/не раскрыта в статике.)
4. Отправить пользователя на подтверждение:
   - `GET https://enter.tochka.com/connect/authorize?client_id=...&response_type=code&state=...&redirect_uri=...&scope=...&consent_id=...`
   - Параметры: `client_id`, `response_type=code`, `state` (произвольная строка), `redirect_uri`, `scope` (через пробел, тот же набор), `consent_id`.
5. Обмен `code` на токены:
   - `POST https://enter.tochka.com/connect/token`
   - Параметры: `client_id`, `client_secret`, `grant_type=authorization_code`, `scope`, `redirect_uri`, `code` (code приходит на redirect_uri; в тексте примера поле code не показано, но описано «обменять code на токены»; время жизни code — 5 минут).
   - Пример ответа:
     ```json
     {"access_token":"JlvB7rgB0Q9vuuh0YNVQ4hBkGChIqovR","refresh_token":"ViYnf8sDILwKpvUMcIQJEqCYy88zW1ys","token_type":"bearer","expires_in":86400}
     ```
6. Обновление токенов (каждые 24 часа):
   - `POST https://enter.tochka.com/connect/token`
   - Параметры: `client_id`, `client_secret`, `grant_type=refresh_token`, `refresh_token=<last_refresh_token>`
   - Возвращается новая пара `access_token` и `refresh_token`.

**Сроки жизни (по доке):** `code` — 5 минут; `access_token` — 24 часа (86400 сек); `refresh_token` — 30 дней. Обновлять по последнему полученному `refresh_token`.

**Scopes/permissions:** `scope` — широкие области (`accounts, balances, customers, statements, sbp, payments, acquiring`). `permissions` — точный перечень операций внутри них. Список scope должен быть одинаковым во всех запросах одного флоу. Для интернет-эквайринга в методах указаны нужные разрешения: `MakeAcquiringOperation`, `ReadAcquiringData` (см. страницы методов).

**Заголовки:**
- `Authorization: Bearer <access_token>` на каждый запрос.
- Если запрос относится к конкретной компании, дополнительно передавать идентификатор компании в заголовке `customerCode` (по доке OAuth). Для acquiring-методов `customerCode` обычно передаётся как query/body параметр (см. методы) — учитывайте конкретную спецификацию метода.

**Introspect (опционально):** `POST https://enter.tochka.com/connect/introspect`, body `access_token=...` (urlencoded). В ответе JWT с `customerCode` (`sub`) и `client_id` (`aud`).

**Не найдено в публичной документации (на просмотренных страницах):** полный текст тела запроса создания consent (JSON-схема) в доступном статическом виде; явный список ошибок OAuth (коды/формат) кроме общих; отдельный sandbox для OAuth.

## 3) Интернет-эквайринг (платёжные ссылки) — операции API

Источник-раздел: https://developers.tochka.com/docs/tochka-api/api/rabota-s-platyozhnymi-ssylkami и https://developers.tochka.com/docs/tochka-api/opisanie-metodov/platyozhnye-ssylki

### 3.1. Общий flow
1. Подключить интернет-эквайринг в интернет-банке (Сервисы → Интернет-эквайринг). Подключение обычно до 2 рабочих дней (после рассмотрения заявки ~10 минут, связь в чате). Источник: https://developers.tochka.com/docs/tochka-api/internet-acquiring-integration
2. Узнать `customerCode` (Get Customers List, `customerType: "Business"`).
3. Узнать `merchantId` (Get Retailers) — особенно если торговых точек несколько.
4. (Рекомендуется) Подключить вебхук `acquiringInternetPayment`.
5. Создать платёжную ссылку (`Create Payment Operation` или `...WithReceipt`).
6. Покупатель оплачивает по ссылке.
7. Получить статус через вебхук / Get Payment Operation Info / Get Payment Operation List.
8. При необходимости: Capture (для двухэтапной оплаты) / Refund / Registry.

### 3.2. Статусы / enum (из доки)

- `status` операции (payment operation): `[CREATED, APPROVED, ON-REFUND, REFUNDED, EXPIRED, REFUNDED_PARTIALLY, AUTHORIZED, WAIT_FULL_PAYMENT]` (default `CREATED`).
- `paymentMode` (способ оплаты): `[sbp, card, tinkoff, dolyame]` (>=1).
- `paymentType` (фактический тип оплаты, присутствует если оплата произведена): `[sbp, card, tinkoff, dolyame, digitalRuble]`.
- `taxSystemCode`: `[osn, usn_income, usn_income_outcome, esn, patent]` (в списке операций также встречается `envd` в enum; в create-with-receipt — без envd; ориентироваться на конкретный метод).
- Retailer `status`: `[NEW, ADDRESS_DADATA, OPEN_ACCOUNT, TWPG_SENDED, RETAILER_CREATED, TERMINAL_CREATED, FILE_SENT, REG, CLOSE]`. Работать с платёжными ссылками можно только при `status=REG` и `isActive=true`.

### 3.3. Эндпоинты (интернет-эквайринг)

Все ниже — production base `https://enter.tochka.com/uapi` (из примеров/страниц). Auth: `Authorization: Bearer <token>`.

#### 1) Получить торговые точки (merchantId)
- **GET** `/acquiring/v1.0/retailers?customerCode={customerCode}`
- Разрешение: `ReadAcquiringData`
- Query: `customerCode` (string, обяз., пример `300000092`)
- Ответ 200 (пример):
  ```json
  {"Data":{"Retailer":[{"status":"REG","isActive":true,"mcc":"5111","rate":2,"name":"ООО Альтер","url":"https://alter.ru","merchantId":"200000000001056","terminalId":"20000032","paymentModes":["sbp","card","tinkoff","dolyame"],"cashbox":"businessRu"}]},
   "Links":{"self":"https://enter.tochka.com/uapi"},"Meta":{"totalPages":1}}
  ```
- Примечания: `merchantId` может отсутствовать при статусах `NEW`, `ADDRESS_DADATA`, `OPEN_ACCOUNT`; `terminalId` заполняется при `TERMINAL_CREATED, FILE_SENT, REG`.
- Источник: https://developers.tochka.com/docs/tochka-api/api/get-retailers-acquiring-v-1-0-retailers-get

#### 2) Создать платёжную ссылку (без фискализации данных в запросе чека)
- **POST** `/acquiring/v1.0/payments`
- Разрешение: `MakeAcquiringOperation`
- Тело (Data):
  - `customerCode` string, **обяз.**, 9 chars (пример `300000092`)
  - `amount` number, **обяз.**, > 0 (пример `1234.00`)
  - `purpose` string, **обяз.**, non-empty, <= 140 chars
  - `redirectUrl` string<uri>, опц., <= 2083 chars (куда отправить после оплаты)
  - `failRedirectUrl` string<uri>, опц., <= 2083 chars (куда отправить при неуспешной оплате)
  - `paymentMode` array<string>, **обяз.**, значения `[sbp, card, tinkoff, dolyame]`, >=1
  - `saveCard` boolean, опц. (предложить сохранить карту)
  - `consumerId` string, опц. (идентификатор покупателя)
  - `merchantId` string, опц. (15 chars) — обязателен по смыслу, если торговых точек несколько (см. описание)
  - `preAuthorization` boolean, опц. (двухэтапная оплата; для СБП не работает)
  - `ttl` integer, опц., >=1 and <=44640 минут, default `10080` (7 дней)
  - `paymentLinkId` string, опц., non-empty, <=45 chars (уникальный номер заказа)
- Ответ 200 Data: `purpose`, `status` (default CREATED), `amount`, `operationId`, `paymentLink`, `consumerId?`, `merchantId?`, `preAuthorization?`, `ttl?`, `paymentLinkId?`, `paymentMode`.
- Пример запроса/ответа: см. источник.
- Источник: https://developers.tochka.com/docs/tochka-api/api/create-payment-operation-acquiring-v-1-0-payments-post

#### 3) Создать платёжную ссылку с чеком (фискализация через партнёров Точки)
- **POST** `/acquiring/v1.0/payments_with_receipt` (в примере curl: `/uapi/acquiring/v1.0/payments_with_receipt`)
- Разрешение: `MakeAcquiringOperation`
- Назначение: «чеки фискализируют партнёры Точка Банка по 54-ФЗ».
- Тело (Data): те же поля, что у Create Payment Operation, плюс:
  - `taxSystemCode` string, опц., `[osn, usn_income, usn_income_outcome, esn, patent]`
  - `Client` object, **обяз.** (в схеме помечен обязательным) — пример: `{ "name": "Иванов Иван Иванович", "email": "ivanov@mail.com", "phone": "+7999999999" }`
  - `Items` array<object>, **обяз.** — пример элемента:
    ```json
    {"vatType":"none","name":"string","amount":"1234.00","quantity":1,
     "paymentMethod":"full_payment","paymentObject":"service","measure":"шт.",
     "Supplier":{"phone":"+7999999999","name":"ООО Альтер","taxCode":"660000000000"}}
    ```
  - `Supplier` object, опц. (верхнего уровня) — пример: `{ "phone":"+7999999999","name":"ООО Альтер","taxCode":"660000000000" }`
- Ответ 200: аналогичен созданию операции + возвращает переданные поля (customerCode/redirectUrl/failRedirectUrl/taxSystemCode/Client/Items/Supplier) в Data.
- Источник: https://developers.tochka.com/docs/tochka-api/api/create-payment-operation-with-receipt-acquiring-v-1-0-payments-with-receipt-post
- **Важно (ограничение публичной схемы):** на странице видны примеры, но полный перечень допустимых значений для `vatType`, `paymentMethod`, `paymentObject`, `measure`, форматы phone/taxCode в статическом тексте не полностью раскрыты (динамическая схема). В отчёте не выдумываю enum’ы — ориентироваться на пример и актуальную схему в UI/API.

#### 4) Получить список операций по платёжным ссылкам
- **GET** `/acquiring/v1.0/payments`
- Query: `customerCode` (обяз.), `fromDate` (YYYY-MM-DD), `toDate` (YYYY-MM-DD), `page` (default 1), `perPage` (default 1000), `status` (enum).
- Ответ: `Data.Operation[]` с полями операции (customerCode, taxSystemCode, paymentType, paymentId, transactionId, createdAt ISO8601, paymentMode, redirectUrl, failRedirectUrl, Client, Items, purpose, amount, status, operationId, paymentLink, merchantId, consumerId, Order[], Supplier, preAuthorization, paidAt, paymentLinkId, CofToken{tokenCardId,cardType,maskedPan}).
- Источник: https://developers.tochka.com/docs/tochka-api/api/get-payment-operation-list-acquiring-v-1-0-payments-get

#### 5) Получить информацию по одной операции
- **GET** `/acquiring/v1.0/payments/{operationId}`
- Разрешение: `ReadAcquiringData`
- Path: `operationId` (string, обяз.)
- Ответ 200: `Data.Operation[]` (структура как в списке операций; в примере возвращается массив с одним объектом) + Links/Meta.
- Источник: https://developers.tochka.com/docs/tochka-api/api/get-payment-operation-info-acquiring-v-1-0-payments-operation-id-get

#### 6) Списать деньги при двухэтапной оплате (capture)
- **POST** `/acquiring/v1.0/payments/{operationId}/capture`
- Разрешение: `MakeAcquiringOperation`
- Назначение: списать ранее замороженные средства (двухэтапная оплата, `preAuthorization=true`; после оплаты приходит webhook со статусом `AUTHORIZED`, затем capture → `APPROVED`).
- Path: `operationId` (string, обяз., пример `48232c9a-ce82-1593-3cb6-5c85a1ffef8f`). *На странице параметр подписан как «Идентификатор подписки» — вероятная неточность текста документации; по смыслу и URL это operationId платежа.*
- Тело запроса: в публичной странице не показано (вероятно пустое). **Не найдено в публичной документации (явно).**
- Ответ 200: `{"Data":{"result":true},"Links":{"self":"https://enter.tochka.com/uapi"},"Meta":{"totalPages":1}}`
- Источник: https://developers.tochka.com/docs/tochka-api/api/capture-payment-acquiring-v-1-0-payments-operation-id-capture-post

#### 7) Возврат платежа (полный/частичный)
- **POST** `/acquiring/v1.0/payments/{operationId}/refund`
- Разрешение: `MakeAcquiringOperation`
- Условия: возврат возможен только для платежей в статусе `APPROVED`; полный или частичный; сумма возврата не больше суммы поступления.
- Path: `operationId` (обяз.)
- Body Data: `amount` number, **обяз.**, > 0 (не больше суммы оплаты)
- Ответ 200: `{"Data":{"isRefund":true,"operationId":"...","amount":"1234.00","date":"2025-04-11","orderId":1}, ...}`
- Особенности (док): возврат по QR-коду почти мгновенно; по карте обычно 3–7 календарных дней (до 30 дней по правилам платёжных систем). **Если покупатель оплатил цифровым рублём — вернуть через API нельзя**, только вручную в личном кабинете интернет-банка.
- Источник: https://developers.tochka.com/docs/tochka-api/api/refund-payment-operation-acquiring-v-1-0-payments-operation-id-refund-post

#### 8) Реестр платежей за день
- **GET** `/acquiring/v1.0/registry`
- Разрешение: `ReadAcquiringData`
- Query: `customerCode` (обяз.), `merchantId` (обяз.), `date` (обяз., YYYY-MM-DD), `paymentId` (опц.)
- Ответ: `Data.Registry[]` с `paymentType`, `totalAmount`, `paymentId`, `payments[]` (`purpose,status,amount,operationId,paymentLink,time,number,commission,enrollmentAmount`).
- Особенности: в реестр попадают только статусы `APPROVED, REFUNDED, REFUNDED_PARTIALLY, WAIT_FULL_PAYMENT`. Если формировать за текущую дату, транзакции по картам за этот день могут не попасть (ещё обрабатываются процессингом).
- Источник: https://developers.tochka.com/docs/tochka-api/api/get-payment-registry-acquiring-v-1-0-registry-get

#### 9) Подписки (рекуррентные) — есть в API, но детальная публичная схема ограничена
- Раздел: https://developers.tochka.com/docs/tochka-api/api/rabota-s-podpiskami
- Методы (по разделу): `Create Subscription`, `Get Subscription List`, `Charge Subscription`, `Set Subscription Status`, `Get Subscription Status`, `Create Subscription With Receipt`.
- Из интеграционной страницы: «Оплатить подписку можно только картой. Платежи, поступившие через подписки, можно вернуть только в интернет-банке.» (https://developers.tochka.com/docs/tochka-api/internet-acquiring-integration)
- Вебхук `acquiringInternetPayment` также используется для подписок (поля `tokenCardId`, `cardType`, `maskedPan` приходят при работе с подписками без графика списания; `paymentLinkId` передаётся при создании ссылки/подписки).
- **Не найдено/не раскрыто в статике:** полные request/response схемы методов подписок. Для реализации подписок нужно смотреть интерактивную документацию методов в браузере.

## 4) Вебхуки (callbacks)

Источник: https://developers.tochka.com/docs/tochka-api/opisanie-metodov/vebhuki и https://developers.tochka.com/docs/tochka-api/api/create-webhook-webhook-v-1-0-client-id-put

### 4.1. Подключение/управление
- Требуется разрешение: `ManageWebhookData` (для работы с вебхуками).
- Создать/заменить: **PUT** `/webhook/v1.0/{client_id}`
  - Path: `client_id` (обяз., уникальный идентификатор приложения; для JWT — показывается рядом с токеном в интернет-банке).
  - Body: `{ "webhooksList": ["..."], "url": "https://..." }`
  - `webhooksList` значения: `[incomingPayment, outgoingPayment, incomingSbpPayment, acquiringInternetPayment, incomingSbpB2BPayment, customWebhook]`
  - `url` обяз., URI, non-empty, <= 2083 chars.
- Другие методы (по доке): `Get Webhooks` (GET `/webhook/v1.0/{client_id}`), `Edit Webhook`, `Delete Webhook`, `Send Webhook` (тестовый).
- Важно для JWT: при перевыпуске JWT обновляется и `client_id` — надо обновить настройки вебхуков. (источник: JWT дока)

### 4.2. Проверка подлинности / формат доставки
- Банк отправляет **POST** на ваш URL при событии.
- Тело вебхука — **JWT-токен в виде строки (не JSON)**, подписанный **RS256**. Нужно расшифровать/проверить подпись на своей стороне.
- Заголовок запроса: `Content-Type: text/plain`.
- «Прежде чем доверять данным из вебхука, проверьте его подпись публичным ключом Точки. Если подпись не сходится — запрос не от Точка Банка.»
- Публичный ключ: в примерах указан в коде «для наглядности», в рабочей интеграции рекомендуется получать ключ по ссылке (конкретная ссылка в извлечённом тексте не приведена) — **точная URL ссылки на публичный ключ в просмотренном тексте не найдена**.

### 4.3. Поведение доставки / ограничения
- Вебхуки отправляются только об успешных операциях.
- Если банк не получил HTTP 200 (получил любой другой ответ), будет повторять отправку **30 раз с интервалом 10 секунд**.
- При создании/изменении вебхука банк проверяет доступность хоста: отправляет по одному тестовому вебхуку на каждое событие; если не получит HTTP 200 — вебхук не будет создан/изменён.
- Подключить/изменить вебхук можно только по **HTTPS на порт 443**.

### 4.4. Событие `acquiringInternetPayment` (для интернет-эквайринга)
Источник: https://developers.tochka.com/docs/tochka-api/opisanie-metodov/vebhuki/acquiringInternetPayment

- Назначение: входящие платежи по платёжным ссылкам (карта, СБП, «Долями»). Обычно доставляется за 5–10 секунд с момента оплаты. Также используется при двухэтапной оплате.
- Набор полей зависит от способа оплаты.

**Оплата картой (`paymentType=card`):**
`amount`, `paymentType` (`card`), `operationId`, `webhookType` (`acquiringInternetPayment`), `customerCode`, `merchantId`, `consumerId`, `purpose`, `status` (`AUTHORIZED` — заморожены, только для двухэтапной оплаты; `APPROVED` — списаны), `paymentLinkId`, `maskedPan` (напр. `220445******0792`), `cardType` (напр. `Mir`), `tokenCardId` (напр. `208452`).
Поля `maskedPan`, `cardType`, `tokenCardId` приходят только при работе с подписками без графика списания.

**Оплата через СБП / цифровой рубль (`paymentType=sbp` или `digitalRuble`):**
`amount`, `paymentType` (`sbp`/`digitalRuble`), `transactionId` (id платежа в СБП), `purpose`, `qrcId`, `merchantId`, `operationId`, `webhookType`, `customerCode`, `payerName` (имя, отчество, первая буква фамилии), `status` (для платежей через СБП всегда `APPROVED`), `paymentLinkId`.

**Оплата через «Долями» (`paymentType=dolyame`):**
`customerCode`, `operationId`, `status` (всегда `APPROVED`), `amount`, `paymentType` (`dolyame`), `webhookType` (`acquiringInternetPayment`), `purpose`, `merchantId`, `paymentLinkId`.

**Пример (из доки):** тело — JWT-строка (пример приведён на странице).

### 4.5. Что делать, если вебхук не пришёл
- Для платёжной ссылки: `Get Payment Operation Info`.
- Для QR-кода: `Get Qr Codes Payment Status`.
- Для оплаты по реквизитам: `Get Statement` (предварительно `Init Statement`).

## 5) Платёжная ссылка — поведение/параметры

Источники: create payment methods + https://developers.tochka.com/docs/tochka-api/opisanie-metodov/platyozhnye-ssylki

- Создание: `POST /acquiring/v1.0/payments` (без чека) или `/acquiring/v1.0/payments_with_receipt` (с чеком).
- В ответе приходит `paymentLink` (URL оплаты) и `operationId`.
- Redirects: `redirectUrl` (после оплаты), `failRedirectUrl` (при неуспешной оплате).
- Срок жизни: `ttl` в минутах, `>=1 && <=44640`, default `10080` (7 дней).
- Поведение по доке: «Платёжная ссылка действует 168 часов (7 дней). После перехода у покупателя есть 1 час на оплату. По истечении он увидит ошибку, но при повторном переходе сформируется новая рабочая страница оплаты.»
- Идентификатор заказа мерчанта: `paymentLinkId` (<=45 chars).
- Двухэтапная оплата: `preAuthorization=true` (заморозка → `AUTHORIZED` webhook → `Capture Payment` → `APPROVED` webhook). Для СБП не предусмотрена.
- Способы оплаты: `paymentMode` `[sbp, card, tinkoff, dolyame]`.
- Сохранение карты: `saveCard` (boolean).
- Платёж цифровым рублём: отдельный способ настраивать не нужно; отличить можно по webhook `paymentType=digitalRuble` (обычная СБП — `sbp`). Возврат цифрового рубля через API невозможен.

## 6) Чеки / фискализация (54-ФЗ)

Источники: https://developers.tochka.com/docs/tochka-api/opisanie-metodov/platyozhnye-ssylki, https://developers.tochka.com/docs/tochka-api/api/create-payment-operation-with-receipt-acquiring-v-1-0-payments-with-receipt-post, https://tochka.com/acquiring/internet/, https://tochka.com/kkt/online-kassy/

- Есть 2 варианта создания ссылки: без фискализации (`Create Payment Operation`) и с фискализацией (`Create Payment Operation With Receipt`).
- Для ссылки с фискализацией: «чеки фискализируют партнёры Точка Банка по 54-ФЗ». В запросе передаются данные чека: `taxSystemCode`, `Client` (name/email/phone), `Items` (vatType, name, amount, quantity, paymentMethod, paymentObject, measure, Supplier...), `Supplier`.
- На продуктовой странице интернет-эквайринга также указано: «Подключим облачную кассу бесплатно. … Стоимость — от 1%, но не менее 5 ₽ с суммы каждой операции. Платить за фискальный накопитель или аренду облачной кассы не нужно.» (маркетинговая информация).
- На странице онлайн-касс: решение «Касса Мультирасчёты» (аренда/продажа) для 54-ФЗ; есть тарифы. Но это уже продукт кассы (offline/online equipment), не API эквайринга.
- Для возвратов по интернет-эквайрингу в API есть `Refund Payment Operation`; отдельного «чека возврата» в API-методах эквайринга **не найдено**. В разделе СБП есть «Сервис СБП: Работа с возвратами» (отдельный сервис).

**Что важно для интеграции:** если нужна фискализация по 54-ФЗ — использовать `payments_with_receipt` и передать корректные данные покупателя/позиций; точные enum’ы VAT/paymentMethod/paymentObject нужно сверить с актуальной схемой метода в developers.tochka.com (в статическом извлечении видны только примеры).

## 7) Ограничения / лимиты / таймауты / rate limits

Подтверждённое:
- `amount` > 0 (number). Валюта в API явно не указана; в примерах рубли (`1234.00`), продукт РФ — **валюта не указана явно в API-доке, предполагается RUB**.
- `purpose` <= 140 chars.
- `redirectUrl` / `failRedirectUrl` <= 2083 chars.
- `paymentLinkId` <= 45 chars.
- `ttl` >=1 и <=44640 минут, default 10080 (7 дней). Ссылка действует 168 часов; после перехода 1 час на оплату.
- `customerCode` — 9 chars (в примерах). `merchantId` — 15 chars.
- `paymentMode` минимум 1 значение.
- Webhook: HTTPS only, port 443; ответ 200 обязателен; retry 30 раз с интервалом 10 сек; тестовый webhook при создании/изменении.
- Webhook payload: JWT RS256, `Content-Type: text/plain`.
- Оплата по ссылке в sandbox недоступна.

**Не найдено в публичной документации:** явные min/max суммы платежа в рублях, валюты (ISO), rate limits (RPS/день), SLA/таймауты API, идемпотентность запросов (idempotency key).

## 8) Требования к мерчанту (подключение)

Источники: https://developers.tochka.com/docs/tochka-api/internet-acquiring-integration, https://tochka.com/acquiring/internet/, https://tochka.com/acquiring/

- Нужен расчётный счёт в Точка Банке (для подключения эквайринга/зачисления). «Чтобы подключить интернет-эквайринг, достаточно открыть расчётный счёт в Точка Банке».
- Подключение может сделать пользователь интернет-банка с правом на подпись (обычно руководитель компании или бухгалтер).
- Доступно для ИП и ООО (по продуктовой странице). Документы для подключения эквайринга отдельно предоставлять не нужно (маркетинг: «не нужно предоставлять документы — достаточно иметь ИП или ООО, а также расчётный счёт в Точка Банке»).
- Путь: Интернет-банк → «Сервисы» → «Интернет-эквайринг» → заявка. Рассмотрение ~10 минут, подключение обычно до 2 рабочих дней.
- Нужно выбрать сервис для фискализации оплат и возвратов (ОФД/партнёр или другой сервис) — см. раздел 6.
- Для API: выбрать способ авторизации (JWT для себя / OAuth2 для платформы).

**Не найдено в публичной документации:** полный список запрещённых MCC/видов деятельности для API-интеграции (есть только маркетинговые ограничения на странице и общие требования к сайту), детали договора/оферты эквайринга.

## 9) Требования к сайту/площадке (для модерации при подключении интернет-эквайринга)

Это критично для проекта (банк проверяет посадочную страницу).

### 9.1. Из страницы Точки (интернет-эквайринг)
Источник: https://tochka.com/acquiring/internet/ (FAQ)

Нужно указать на сайте:
- реквизиты;
- условия оплаты, доставки и возврата;
- политику конфиденциальности.

Технические требования:
- сайт должен работать по протоколу **https** с действующим SSL-сертификатом;
- автоматически перенаправлять пользователей с http на https.

Если эквайринг подключают на соцсети: нужна информация о реквизитах, условиях оплаты, доставки и возврата; конкретного места размещения нет, главное — легко найти (например, в VK в меню или обсуждениях).

Также: «если после проверки сайта станет ясно, что он не соответствует требованиям и его нужно дорабатывать» — срок подключения может увеличиться.

### 9.2. Практический чек-лист из статьи predprinimatel.ru (эксперт Точки)
Источник: https://predprinimatel.ru/articles/site-acquiring/ (Точка/Предприниматель.ру, «эксперт по интернет-эквайрингу в Точке Анатолий Семененко»)

Что должно быть на сайте:
- **Оферта** (публичная оферта) — обязательна при дистанционной продаже; можно отдельным документом или условиями на сайте.
- **Цены** на товары/услуги в рублях; подробное описание/характеристики.
- **Полная информация о товарах/услугах** (состав, размеры, сроки хранения и т.п.).
- **Реквизиты компании**: юр. название ИП/ООО, ИНН, ОГРН/ОГРНИП; адрес фактического местонахождения и др. реквизиты (разместить текстом/ссылкой в шапке или футере).
- **Способы оплаты**: указать, какие платёжные карты принимаете (VISA, MasterCard, МИР) и как происходит оплата (переход на платёжную страницу банка, ввод данных карты, 3D-Secure, упоминание PCI DSS/SSL — как пример оформления в статье).
- **Доставка**: способы, география, стоимость, сроки/условия.
- **Возврат денег/отказ от услуги**: правила возврата, сроки, условия.
- **Политика конфиденциальности** и **согласие на обработку персональных данных**.
- Основной язык сайта — русский (или одним из основных).
- Нельзя размещать запрещённую законом информацию и продавать запрещённые товары (рецептурные лекарства, табак, алкоголь, наркотики, оружие и др. запрещённые к продаже товары) — иначе эквайринг не подключат.

### 9.3. Выжимка «что должно быть на посадочной» (для PlanetUP / приём оплаты за услуги)
- Юрлицо/ИП: название, ИНН, ОГРН/ОГРНИП (+ контакты/адрес фактического местонахождения).
- Описание услуг и цены в RUB.
- Оферта/пользовательское соглашение (условия оказания услуг/продажи).
- Политика конфиденциальности и согласие на обработку ПДн.
- Порядок оплаты (карты/СБП/др.), безопасность оплаты (платёжная страница банка/эквайера).
- Порядок предоставления услуги/доставки (если применимо) и сроки.
- Порядок возврата/отмены и возврата денег.
- HTTPS + действующий SSL + редирект HTTP→HTTPS.
- Страницы/блоки легко найти (футер/меню).

## 10) Что НЕ найдено в публичной документации (важные пробелы)

- Полная публичная спецификация OpenAPI/Swagger JSON для скачивания (на страницах есть UI-документация).
- Явные rate limits / квоты API.
- Явные min/max суммы платежа, валюта поля `amount` (ISO), формат округления.
- Полная схема полей чека (Items/Client/Supplier) с enum’ами `vatType/paymentMethod/paymentObject/measure` в статически доступном виде (видны примеры, но не полный справочник).
- Точная публичная ссылка на RSA public key для проверки webhook JWT (в тексте есть требование проверять подпись и рекомендация «получать ключ по ссылке», но URL ключа не приведён в просмотренном фрагменте).
- Явный sandbox для OAuth client_credentials/consent flow (есть sandbox API v2 с фиксированным токеном).
- Полная схема методов подписок (Create/Charge/Status etc.) в статически извлечённом виде.
- Идемпотентность создания платежа (есть `paymentLinkId`, но не описан как idempotency key).
- Детали механизма «Capture Payment» body/headers кроме path `operationId` (страница минимальная; тело не показано — вероятно без тела).
- Явные IP-адреса/allowlist для вебхуков.

## 11) Практические заметки для Java/Spring Boot интеграции

- Авторизация: хранить JWT (или OAuth access/refresh) безопасно; обновлять OAuth access_token каждые 24ч по refresh_token (30 дней). Для JWT — мониторить срок и перевыпуск (меняется client_id).
- Для платежа: создавать операцию через `POST /acquiring/v1.0/payments` (или `_with_receipt`), сохранять `operationId`, `paymentLink`, `status`, `paymentLinkId`.
- Статус: опираться на webhook `acquiringInternetPayment` (быстро, 5–10 сек) + fallback опрос `GET /acquiring/v1.0/payments/{operationId}`.
- Webhook endpoint: принимать `text/plain` JWT, проверять RS256 подпись публичным ключом Точки, затем парсить payload; отвечать строго **HTTP 200** быстро, иначе банк будет ретраить (30 попыток, раз в 10 сек). Эндпоинт должен быть HTTPS:443.
- Двухэтапная оплата: `preAuthorization=true` → ждать `AUTHORIZED` → `POST .../capture` → ждать `APPROVED`.
- Возврат: `POST .../refund` с amount; учитывать, что digitalRuble возврат через API недоступен.
- Сверка: `GET /acquiring/v1.0/registry` по дате/merchantId.
