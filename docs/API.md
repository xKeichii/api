# API: instrukcja użycia

Ten dokument opisuje, co wysłać w każdym żądaniu. Możesz użyć Postmana, Insomnii, Thunder Client lub dowolnego klienta HTTP. Interaktywna dokumentacja Swagger UI jest dostępna lokalnie pod adresem `http://localhost:8080/api-docs` lub na serwerze pod adresem `https://api.54-36-162-208.sslip.io/api-docs`. W Swagger UI możesz wybrać serwer docelowy; pełna specyfikacja OpenAPI jest w [openapi.json](openapi.json).

## Przygotowanie

Uruchom API i bazę zgodnie z głównym [README](../README.md). Lokalny adres bazowy to:

```text
http://localhost:8080/api
```

W Postmanie możesz zaimportować `openapi.json` przez **Import** i wybrać plik z repozytorium. Alternatywnie utwórz żądania ręcznie według przykładów niżej.

Dla żądań z JSON-em ustaw nagłówek:

| Nagłówek | Wartość |
| --- | --- |
| `Content-Type` | `application/json` |

Żądania do profilu i wylogowania wymagają tokenu otrzymanego po logowaniu:

| Nagłówek | Wartość |
| --- | --- |
| `Authorization` | `Bearer <token>` |

W Postmanie możesz ustawić go w zakładce **Authorization**, typ **Bearer Token**. Wklej sam token, bez prefiksu `Bearer`.

## Rejestracja

**Metoda i URL:** `POST http://localhost:8080/api/auth/register`

**Headers:** `Content-Type: application/json`

**Body** (raw, JSON):

```json
{
  "email": "ania@example.com",
  "password": "BezpieczneHaslo123!",
  "displayName": "Ania"
}
```

Odpowiedź `201 Created`:

```json
{
  "message": "Konto zostało utworzone.",
  "user": {
    "id": "1",
    "email": "ania@example.com",
    "displayName": "Ania",
    "bio": ""
  }
}
```

Rejestracja nie loguje automatycznie użytkownika. Zaloguj się, aby dostać token.

## Logowanie

**Metoda i URL:** `POST http://localhost:8080/api/auth/login`

**Headers:** `Content-Type: application/json`

**Body** (raw, JSON):

```json
{
  "email": "ania@example.com",
  "password": "BezpieczneHaslo123!"
}
```

Odpowiedź `200 OK`:

```json
{
  "token": "<JWT>",
  "expiresAt": "2026-09-29T15:00:00.000Z",
  "refreshToken": "<refresh token>",
  "refreshExpiresAt": "2026-10-29T14:00:00.000Z",
  "user": {
    "id": "1",
    "email": "ania@example.com",
    "displayName": "Ania",
    "bio": ""
  }
}
```

JWT w polu `token` jest ważny przez godzinę. Używaj go w nagłówku `Authorization`. Refresh token jest ważny przez 30 dni i służy wyłącznie do uzyskania nowego zestawu tokenów:

## Odświeżenie tokenu

**Metoda i URL:** `POST http://localhost:8080/api/auth/refresh`

**Headers:** `Content-Type: application/json`

**Body** (raw, JSON):

```json
{
  "refreshToken": "<refresh token otrzymany przy logowaniu>"
}
```

Odpowiedź `200 OK` ma pola `token`, `expiresAt`, `refreshToken` i `refreshExpiresAt`. Każde odświeżenie unieważnia poprzedni refresh token — zapisz i używaj nowego tokenu z odpowiedzi. Nieprawidłowy, wykorzystany lub wygasły refresh token zwraca `401`.

## Pobranie profilu

**Metoda i URL:** `GET http://localhost:8080/api/auth/me`

**Headers:** `Authorization: Bearer <token>`

**Body:** brak

Odpowiedź `200 OK`:

```json
{
  "user": {
    "id": "1",
    "email": "ania@example.com",
    "displayName": "Ania",
    "bio": ""
  }
}
```

## Edycja profilu

**Metoda i URL:** `PATCH http://localhost:8080/api/auth/me`

**Headers:** `Authorization: Bearer <token>` oraz `Content-Type: application/json`

**Body** (raw, JSON):

```json
{
  "displayName": "Ania Kowalska",
  "bio": "Lubię podróże i kawę."
}
```

Możesz wysłać samo `displayName`, samo `bio` albo oba pola. E-mail jest tylko do odczytu i nie może znaleźć się w body.

Odpowiedź `200 OK` zawiera obiekt `user` z aktualnym profilem, w takim samym formacie jak odpowiedź z pobrania profilu.

## Usuwanie konta

**Metoda i URL:** `DELETE http://localhost:8080/api/auth/me`

**Headers:** `Authorization: Bearer <token>` oraz `Content-Type: application/json`

**Body** (raw, JSON):

```json
{
  "password": "BezpieczneHaslo123!"
}
```

Podaj aktualne hasło, aby potwierdzić usunięcie konta. Odpowiedź `200 OK`:

```json
{
  "message": "Konto zostało usunięte."
}
```

Usunięcie konta unieważnia wszystkie jego sesje. Operacja jest nieodwracalna.

## Wylogowanie

**Metoda i URL:** `POST http://localhost:3000/api/auth/logout`

**Headers:** `Authorization: Bearer <token>`

**Body:** brak

Odpowiedź `200 OK`:

```json
{
  "message": "Wylogowano pomyślnie."
}
```

Wylogowanie unieważnia sesję w bazie. Token nie będzie już działał.

## Produkty

Lista i szczegóły produktów są publiczne. Tworzenie, edycja i usuwanie wymagają tokenu administratora w nagłówku `Authorization: Bearer <token>`.

### Lista produktów

**Metoda i URL:** `GET http://localhost:8080/api/products?page=1&limit=20&minPrice=10&maxPrice=50&search=kawa&availability=available&sortBy=price&order=asc`

Parametry `page` i `limit` są opcjonalne. Domyślne wartości to `1` i `20`; `limit` może wynosić maksymalnie `100`. Produkty można filtrować po cenie (`minPrice`, `maxPrice` — wartości graniczne są wliczane), tekście (`search` — fragment nazwy lub opisu, bez rozróżniania wielkości liter) oraz dostępności (`availability=available` dla `quantity > 0`, `availability=unavailable` dla `quantity = 0`). Jeśli podasz oba limity ceny, `minPrice` nie może być większe od `maxPrice`. Sortowanie wybierzesz parametrami `sortBy` (`addedAt`, `name`, `price` lub `quantity`) i `order` (`asc` albo `desc`). Domyślnie lista jest sortowana po dacie dodania malejąco. Przy jednakowej wartości kolejność rozstrzyga identyfikator malejąco.

Odpowiedź `200 OK`:

```json
{
  "items": [
    {
      "id": "1",
      "name": "Kawa ziarnista",
      "description": "Kawa arabica 1 kg",
      "price": 49.99,
      "addedAt": "2026-11-17T08:30:00.000Z",
      "quantity": 12
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 137
}
```

### Pobranie produktu

**Metoda i URL:** `GET http://localhost:8080/api/products/1`

Odpowiedź `200 OK` zawiera obiekt `{ "item": { ... } }`. Nieistniejący produkt zwraca `404`.

### Utworzenie produktu

**Metoda i URL:** `POST http://localhost:8080/api/products`

**Headers:** `Authorization: Bearer <token>` oraz `Content-Type: application/json`

**Body** (raw, JSON):

```json
{
  "name": "Kawa ziarnista",
  "description": "Kawa arabica 1 kg",
  "price": 49.99,
  "quantity": 12
}
```

Data `addedAt` jest nadawana automatycznie przez bazę. Odpowiedź `201 Created` zawiera utworzony produkt jako `item`.

### Aktualizacja produktu

**Metoda i URL:** `PUT http://localhost:8080/api/products/1`

**Headers:** `Authorization: Bearer <token>` oraz `Content-Type: application/json`

Wyślij wszystkie pola `name`, `description`, `price` i `quantity` w body, w takim samym formacie jak przy tworzeniu. Odpowiedź `200 OK` zawiera zaktualizowany produkt. Nieistniejący produkt zwraca `404`.

### Usunięcie produktu

**Metoda i URL:** `DELETE http://localhost:8080/api/products/1`

**Headers:** `Authorization: Bearer <token>`

Odpowiedź `204 No Content` oznacza powodzenie. Nieistniejący produkt zwraca `404`.

## Raporty produktów

Raport dzienny jest generowany o 00:05 czasu `Europe/Warsaw` za poprzedni dzień kalendarzowy. Zawiera liczbę utworzonych tego dnia rekordów produktów, również tych później usuniętych. Nie sumuje wartości `quantity`.

### Lista raportów

**Metoda i URL:** `GET http://localhost:8080/api/reports?page=1&limit=20`

**Headers:** `Authorization: Bearer <token>` administratora

Parametry `page` i `limit` są opcjonalne. Domyślne wartości to `1` i `20`; `limit` może wynosić maksymalnie `100`. Odpowiedź `200 OK` zawiera raporty od najnowszego wraz z względnym adresem do pobrania PDF-u:

```json
{
  "items": [
    {
      "reportDate": "2026-12-14",
      "totalProducts": "5",
      "generatedAt": "2026-12-15T07:05:00.000Z",
      "downloadUrl": "/api/reports/2026-12-14/download"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

### Pobranie raportu PDF

**Metoda i URL:** `GET http://localhost:8080/api/reports/2026-12-07/download`

**Headers:** `Authorization: Bearer <token>` administratora

Podaj datę w formacie `YYYY-MM-DD`. Odpowiedź `200 OK` zawiera plik PDF. Raport, który jeszcze nie został wygenerowany lub nie istnieje, zwraca `404`.

## Walidacja i błędy

- E-mail musi mieć poprawny format; jest zapisywany małymi literami.
- Hasło przy rejestracji musi mieć co najmniej 8 i maksymalnie 72 bajty UTF-8. Jest przechowywane jako hash bcrypt, nigdy w postaci jawnej.
- Nazwa wyświetlana ma od 1 do 80 znaków.
- Opis profilu ma maksymalnie 280 znaków.
- Przy edycji profilu wyślij co najmniej jedno z pól `displayName` lub `bio`. Nieznane pola są odrzucane.
- Nazwa produktu ma od 1 do 160 znaków, opis maksymalnie 5000 znaków, cena jest nieujemna i ma maksymalnie dwa miejsca po przecinku, a ilość jest nieujemną liczbą całkowitą.

Najczęstsze statusy odpowiedzi: `201` — konto utworzone, `200` — sukces, `400` — niepoprawny JSON lub dane, `401` — błędne dane logowania, nieprawidłowe hasło przy usuwaniu konta albo brak/niepoprawny/wygasły/unieważniony token, `404` — nie znaleziono użytkownika, `409` — konto z tym e-mailem już istnieje, `500` — nieoczekiwany błąd serwera.

Błąd walidacji zawiera `error` oraz `details` z nazwą pola i komunikatem, na przykład:

```json
{
  "error": "Nieprawidłowe dane.",
  "details": [
    {
      "field": "email",
      "message": "Podaj poprawny adres e-mail."
    }
  ]
}
```