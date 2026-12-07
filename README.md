# Gentleman's Wardrobe 👔

**An AI-powered men's stylist that you can also walk through in 3D.**

Type what you need to wear. The AI builds a complete outfit from a catalog of **15 suit guides and 63 clothing items**, with a short explanation, and you can swap pieces, ask for changes and save the look. Or step through the door of a virtual wardrobe and explore it on your phone.

**Live demo:** https://gentlemans-wardrobe-ai.netlify.app  
**3D walk-through:** https://gentlemans-wardrobe-ai.netlify.app/walk/  
**Demo video:** https://youtu.be/LHMZp7eheHg?si=f_rL-7f-rGjeXDZt

**Built for:** AI OpenBuild Hackathon

---

## 🎯 Problem Statement

Young men often struggle to choose the right outfit for interviews, weddings, dates and other occasions.

They may not know:

- Which suit, shirt, tie and shoes work well together.
- Which colours complement each other.
- How to dress appropriately within their budget.

Most online fashion advice is scattered and generic.

**Gentleman's Wardrobe gives one personalised answer to one specific request, and lets you explore it in a space that feels like a real wardrobe.**

## ✨ Features

### 1. AI Stylist

A single text bar. Describe the occasion, budget and colours in your own words. The AI answers with a **suit look**, a **look without a suit**, or **both**, depending on how specific the request is. Each piece shows its picture if it is in the catalog, otherwise its name.

- **Swap:** change any piece instantly from the catalog (no AI call).
- **Follow-ups:** "make it cheaper", "a darker suit", "different shoes".
- **Share this look** with the Web Share sheet, or copy it.
- **Start over** at any time.

### 2. 3D Walk-through (`/walk/`)

A first-person walk through a wardrobe, built with three.js.

- Open the door and glide in. Walk with an on-screen joystick (phones) or W A S D (desktop). Drag to look around. A top menu jumps to any station.
- **Suits cupboard:** the 15 suit guides.
- **Style cupboard:** the AI stylist, with a mirror.
- **Accessories drawer:** watches, belts, ties and pocket squares.
- **Iron & Info:** tap the iron to get an ironing guide (heat, steam and steps for a chosen garment), plus Reviews, FAQ, Terms and Privacy.
- **Saved looks board:** looks you save (up to 12, stored in your browser) fill the board.
- **Window:** a quiet view outside.
- Falls back to the normal site if 3D is unavailable (no WebGL, low-power device, lost 3D context), and respects reduced-motion settings.

### 3. Suit Guides

15 suit styles with occasions, colours and detailed recommendations for shirts, ties, shoes, belts, watches and glasses.

### 4. Ironing Guide

Choose what you want to iron (cotton shirt, wool suit, silk tie, linen, knitwear and more) and get the heat setting, steam advice, whether to use a pressing cloth, step-by-step instructions and what to avoid. The care label always comes first.

### 5. Also included

- Reviews, FAQ, Terms of Use and Privacy Policy.
- Custom 404 page, `robots.txt` and `sitemap.xml`.

## 🤖 How AI Works

**Model:** `openai/gpt-oss-20b` through the Groq API, called from a Netlify serverless function (`netlify/functions/stylist.js`).

### Workflow

1. The visitor types a request (3 to 300 characters). For follow-ups, the previous look is sent too.
2. The server validates the input, applies a rate limit (8 requests a minute per visitor) and checks a 10-minute answer cache.
3. The AI receives the catalog of suits and clothing items, including colour and formality information.
4. The model returns structured JSON: a suit look, a look without a suit, both, or an off-topic flag.
5. The server validates every returned ID against the real catalog and the correct slot.
6. The result is displayed. Swap uses the local catalog and needs no AI call.

### Safety and Validation

- Input validation: type, minimum and maximum length, request size.
- Only catalog IDs are accepted. Invented IDs are discarded.
- Each item must belong to the right slot. For example, a tie cannot be chosen as shoes.
- One top layer per look.
- Off-topic requests are refused.
- If the AI answer is unusable, the closest suit from the guides is used (and the visitor is told).
- A failed follow-up keeps the current look instead of replacing it.
- Rate limit and short answer cache protect the free API tier.

### Example Request

```json
{
  "message": "Interview next week, navy, mid budget",
  "previous": null
}
```

### Example Response (shortened)

```json
{
  "show": "both",
  "fallback": false,
  "suit": {
    "outfitId": "navy",
    "reason": "...",
    "pieces": [
      {
        "slot": "shirt",
        "id": "shirt-white",
        "name": "White shirt",
        "image": "images/shirt-white.webp"
      }
    ]
  },
  "alternative": {
    "title": "Smart casual",
    "reason": "...",
    "pieces": [{ "slot": "blazer", "id": "...", "name": "...", "image": "..." }]
  }
}
```

## 🛠️ Tech Stack

| Technology                      | Purpose                                            |
| ------------------------------- | -------------------------------------------------- |
| Groq API – `openai/gpt-oss-20b` | AI outfit selection and reasoning                  |
| Netlify                         | Static hosting and serverless functions            |
| three.js 0.170.0                | 3D walk-through (loaded from a CDN, no build step) |
| HTML, CSS, vanilla JavaScript   | Frontend, no framework                             |
| Node test runner, Playwright    | Unit tests and browser tests                       |
| Google Gemini                   | AI-generated suit and clothing images              |
| Claude and ChatGPT              | AI assistance during development                   |

**Data:** no external datasets. The clothing catalog is created by hand in `data/outfits.json` and `data/items.json`.

## 📁 Project Structure

```text
index.html, app.js, styles.css, stylist-ui.js   Main site
walk/                                            3D walk-through (scene, controls, panels, ironing guide)
netlify/functions/stylist.js                     AI stylist backend
data/                                            Suit and clothing catalog
tests/                                           Unit, SEO and browser tests
.github/workflows/test.yml                       Continuous integration
```

## ⚠️ Limitations and Failure Handling

The stylist was tested with simulated AI responses and the real catalog.

### Tested Failure Cases

| Scenario                          | Expected Behaviour                                |
| --------------------------------- | ------------------------------------------------- |
| AI returns an invalid item ID     | Invalid item is discarded                         |
| AI puts an item in the wrong slot | Item is discarded                                 |
| AI returns invalid JSON           | Closest suit from the guides is used              |
| A follow-up cannot be applied     | Current look is kept, visitor is told             |
| AI service is unavailable         | Clear error message with what to do               |
| API key is missing                | Service reports unavailable                       |
| Too many requests                 | Request is refused with a wait message (HTTP 429) |
| 3D not supported                  | Message and a link to the normal site             |

### Known Limitations

- Clothing items have no individual prices, so a budget in the request guides the choice but is not an exact filter.
- Outfit quality depends on the AI model and may occasionally produce unusual combinations.
- Reviews and saved looks are stored in the visitor's browser and are not shared between visitors.
- The free Groq tier has rate limits.
- All clothing images are AI-generated, so small details such as stitching may differ from real products.
- The 3D walk-through depends on the device. Older phones may run it slowly.
- The ironing guide is general advice based on standard care-label heat levels. The garment's care label always comes first.

## 🔐 Privacy and Security

- The text typed in the stylist (and the previous look, for follow-ups) is sent to our server and then to the AI service. No photos, names or emails are requested.
- Requests are not kept in a database. The server briefly holds a recent answer in memory (about 10 minutes) and counts requests per visitor for about a minute to limit misuse.
- Reviews, saved looks and settings stay in the visitor's browser.
- The Groq API key is stored as a Netlify environment variable and never appears in frontend code.
- User text is never inserted into the page as HTML, and saved looks are rebuilt from the catalog when read.

## 🚀 Run Locally

### Prerequisites

- Node.js 20 or newer
- npm
- Groq API key
- Netlify CLI

### Installation

**1. Install the Netlify CLI**

```bash
npm install -g netlify-cli
```

**2. Configure your environment variable**

Create a `.env` file in the project root (it is already in `.gitignore`):

```env
GROQ_API_KEY=your_key_here
```

Get your API key from [Groq Console](https://console.groq.com/keys).

**3. Start the development server**

```bash
netlify dev
```

**4. Open the website**

```text
http://localhost:8888          main site
http://localhost:8888/walk/    3D walk-through
```

## 🌐 Deployment

1. Connect your GitHub repository to Netlify.
2. Add `GROQ_API_KEY` under Site Settings → Environment Variables (mark it as a secret).
3. Deploy the site.

## 🧪 Testing

### Run Tests

| Command            | Description                                                   |
| ------------------ | ------------------------------------------------------------- |
| `npm test`         | Unit tests (no API key and no browser needed)                 |
| `npm run test:e2e` | Browser test of the 3D walk in a phone-sized headless browser |
| `npm run test:all` | Both                                                          |

### Test Coverage

| Test File               | What It Checks                                                                                                                                                                                                                                                                                      |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/data.test.js`    | 15 suit guides and the clothing catalog: unique IDs, required fields, valid categories and colours, and that every image file exists                                                                                                                                                                |
| `tests/stylist.test.js` | The stylist function with a mocked AI: input validation, invented IDs, wrong slots, off-topic requests, fallback suit, failed follow-ups, AI and key errors, caching, rate limiting                                                                                                                 |
| `tests/ironing.test.js` | Ironing guide data: complete items, heat levels that match care-label dots (110 °C, 150 °C, 200 °C), delicate fabrics never on high heat, leather never ironed                                                                                                                                      |
| `tests/seo.test.js`     | Title, description, one H1, canonical and social tags, structured data, `robots.txt`, `sitemap.xml`, the 404 page, the link to the walk, and that Terms and Privacy match what the site does                                                                                                        |
| `tests/walk.e2e.mjs`    | The 3D walk in a headless phone-sized browser: door, glide, every station, stylist flow with a mocked backend (validation, looks, swap, follow-up, save), accessories, saved looks, ironing guide, reviews, FAQ, terms, privacy, window, no console errors, and the fallback when 3D is unavailable |

### Continuous Integration

GitHub Actions runs the tests on every push and pull request (`.github/workflows/test.yml`).

### Testing Limitations

The automated tests do not cover:

- The live Groq API (a mock is used so tests are repeatable and need no key).
- The quality of the AI's style advice.
- Real-phone performance, which was checked by hand.

## 👨‍💻 Team

**Irfan**  
Second-year B.Tech CSE Student  
ACE Engineering College, Hyderabad

---

<p align="center">
  <strong>Gentleman's Wardrobe</strong><br>
  <em>Dress better. Feel confident. Make every occasion count.</em>
</p>
