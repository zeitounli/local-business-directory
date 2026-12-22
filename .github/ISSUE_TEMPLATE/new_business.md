---
name: New business listing
about: Suggest a public business listing for the directory
title: "[Listing]: "
assignees: ""
---

## Business details

- Unique ID (lowercase, hyphen-separated):
- Public business phone:
- City (English and Persian):
- Category (English and Persian):
- Public rating (0–5, only if verifiable):
- Rating source URL:

## English listing

- Name:
- Address:
- Original description:
- Tags (comma-separated):

## Persian listing

- نام:
- نشانی:
- توضیح بازنویسی‌شده:
- برچسب‌ها (با ویرگول جدا کنید):

## Source and permission

- Public source URL:
- Have you confirmed the details and permission to publish the business contact information?:
- Date verified:

Only submit public business information. Do not include private personal data or copy descriptions from sources without permission. Do not guess ratings; include a rating only when its public source is identified. If no rating is available, say so rather than inventing one.

## Suggested JSON record

```json
{
  "id": "city-example-cafe",
  "phone": "PUBLIC_BUSINESS_PHONE",
  "rating": 4.5,
  "city": { "fa": "شهر", "en": "City" },
  "fa": {
    "name": "نام کسب‌وکار",
    "category": "کافه",
    "address": "نشانی عمومی",
    "description": "توضیح بازنویسی‌شده",
    "tags": ["برچسب"]
  },
  "en": {
    "name": "Business Name",
    "category": "Café",
    "address": "Public address",
    "description": "Original concise description",
    "tags": ["Tag"]
  }
}
```

The sample rating above is a placeholder: replace it only with a verified, publicly available rating and include its source above. The current data schema requires a numeric rating; if no sourced rating is available, explain that in the issue and a maintainer can discuss changing the schema rather than publishing a guessed score.
