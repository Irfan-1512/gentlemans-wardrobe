# Gentleman's Wardrobe 👔

**An AI-powered men's personal stylist.**

Tell the AI your occasion, budget, and preferred colour. It creates a complete outfit using a catalog of **15 suit guides and 63 clothing items**, along with an explanation of why the combination works.

<p align="center">
  **Live Demo:** [ADD_YOUR_NETLIFY_LINK](ADD_YOUR_NETLIFY_LINK)  
  **Demo Video:** [ADD_YOUR_VIDEO_LINK](ADD_YOUR_VIDEO_LINK)
</p>

**Built for:** AI OpenBuild Hackathon

---

## 🎯 Problem Statement

Young men often struggle to choose the right outfit for interviews, weddings, dates, and other occasions.

They may not know:

- Which suit, shirt, tie, and shoes work well together.
- Which colours complement each other.
- How to dress appropriately within their budget.

Most online fashion advice is scattered and generic.

**Gentleman's Wardrobe solves this by providing one personalized outfit for one specific occasion.**

## ✨ Features

### 1. AI Stylist

Describe your occasion, budget, and preferred colour. The AI generates a complete outfit with a short explanation.

### 2. Two Outfit Styles

- **Formal:** Suit, shirt, tie, pocket square, shoes, belt, and watch.
- **Smart Casual:** Shirt, sweater, blazer, pants, shoes, belt, watch, outerwear, and accessories.

### 3. Suit Guides

- 15 different suit styles.
- Filters by occasion and colour.
- Detailed recommendations for shirts, ties, shoes, belts, watches, and glasses.

### 4. Additional Features

- Reviews section.
- Terms of Use.
- Privacy Policy.

## 🤖 How AI Works

**Model:** `openai/gpt-oss-20b` through the Groq API.

The AI stylist works through a Netlify serverless function.

### Workflow

1. The user provides an occasion, budget, and colour preference.
2. The application filters suits according to the selected budget.
3. The AI receives the available suits and clothing catalog, including colour and formality information.
4. The model selects an outfit and returns structured JSON.
5. The application validates the returned IDs against the actual catalog.
6. The final outfit and explanation are displayed to the user.

### Safety and Validation

- Budget filtering happens before the AI receives the available suits.
- Every returned suit and clothing item ID is validated.
- Each item must belong to the correct category. For example, a tie cannot be selected as shoes.
- Invalid clothing items are automatically discarded.

### Example Input

```json
{
  "occasion": "wedding",
  "budget": 40000,
  "colorPref": "any"
}
```

### Example Output

```json
{
  "mode": "suit",
  "outfitId": "black",
  "reason": "...",
  "pieces": {
    "shirt": "shirt-white",
    "tie": "tie-black",
    "pocket": "pocket-white",
    "shoes": "shoes-black-oxford",
    "belt": "belt-black",
    "watch": "watch-steel-black"
  },
  "fallback": false
}
```

## 🛠️ Tech Stack

| Technology                      | Purpose                                 |
| ------------------------------- | --------------------------------------- |
| Groq API – `openai/gpt-oss-20b` | AI outfit selection and reasoning       |
| Netlify                         | Static hosting and serverless functions |
| Google Gemini                   | AI-generated suit and clothing images   |
| Claude (Anthropic)              | AI assistance during development        |
| HTML, CSS, JavaScript           | Frontend development                    |

**Data:** No external datasets were used. The clothing catalog is manually created and maintained in:

- `data/outfits.json`
- `data/items.json`

## ⚠️ Limitations and Failure Handling

The application was tested using simulated AI responses and real catalog data.

### Tested Failure Cases

| Scenario                      | Expected Behaviour                                       |
| ----------------------------- | -------------------------------------------------------- |
| AI returns an invalid item ID | Invalid item is discarded                                |
| AI returns an invalid suit ID | Application falls back to a suitable suit guide          |
| AI returns invalid JSON       | Application uses its fallback mechanism                  |
| AI service is unavailable     | Friendly error message is displayed                      |
| API key is missing            | AI service returns an unavailable response               |
| Very low budget               | Only suits within the applicable budget band are offered |

### Known Limitations

- Clothing items do not have individual prices, so the budget currently affects suit selection only.
- Outfit quality depends on the AI model and may occasionally produce unusual combinations.
- Colour and formality tags guide outfit selection but cannot guarantee perfect coordination.
- Reviews are stored in the visitor's browser and are not shared between visitors.
- The free Groq tier has API rate limits.
- All clothing images are AI-generated, so small details such as stitching may differ from real products.

## 🔐 Privacy and Security

- Only the occasion, budget band, and colour preference are sent to the AI.
- Names, email addresses, and photos are not collected by the application.
- The Groq API key is stored as a Netlify environment variable.
- The API key is never exposed in frontend code.

## 🚀 Run Locally

### Prerequisites

- Node.js
- npm
- Groq API key
- Netlify CLI

### Installation

**1. Install the Netlify CLI**

```bash
npm install -g netlify-cli
```

**2. Configure your environment variable**

Create a `.env` file in the project root:

```env
GROQ_API_KEY=your_key_here
```

Get your API key from [Groq Console](https://console.groq.com/keys).

**3. Start the development server**

```bash
netlify dev
```

**4. Open the local website**

Usually available at:

```text
http://localhost:8888
```

## 🌐 Deployment

The project can be deployed using Netlify.

1. Connect your GitHub repository to Netlify.
2. Add `GROQ_API_KEY` under Site Settings → Environment Variables.
3. Save the configuration.
4. Deploy the website.

## 🧪 Testing

The project includes automated unit tests and browser-based end-to-end tests.

### Run Tests

| Command            | Description                                      |
| ------------------ | ------------------------------------------------ |
| `npm test`         | Runs unit tests without requiring a real API key |
| `npm run test:e2e` | Runs browser-based tests                         |
| `npm run test:all` | Runs both test suites                            |

### Test Coverage

| Test File               | What It Checks                                                                                                                                                                                                                                                                                                                                           |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| `tests/data.test.js`    | 15 suit guides, clothing catalog, unique IDs, required fields, valid categories, colours, and image file existence.                                                                                                                                                                                                                                      |
| `tests/stylist.test.js` | Request validation, invalid JSON, catalog validation, incorrect IDs, wrong item categories, off-topic requests, fallback behaviour, follow-ups, API failures, caching, and rate limiting.                                                                                                                                                                |
| `tests/ironing.test.js` | Ironing guide data: complete item information, care-label heat levels (1, 2, and 3 dots correspond to 110°C, 150°C, and 200°C), delicate fabrics are never assigned high heat, and leather is never ironed.                                                                                                                                              |
| `tests/walk.e2e.mjs`    | The 3D walk in a headless phone-sized browser: door animation, glide inside, all 15 suits, stylist workflow (validation, two looks, swapping, follow-ups, saving, and starting over), accessories drawer, saved looks (two-tap removal), ironing guide, reviews, FAQ, terms and privacy, window, no console errors, and fallback when 3D is unavailable. |     |

### Continuous Integration

GitHub Actions automatically runs the tests on every push and pull request.

Workflow file:

```text
.github/workflows/test.yml
```

### Testing Limitations

The automated tests do not cover:

- Live Groq API responses (mock responses are used).
- The actual quality of AI-generated style recommendations.
- Real-phone performance, which was checked manually.

## 👨‍💻 Team

**Irfan**  
Second-year B.Tech CSE Student  
ACE Engineering College, Hyderabad

---

<p align="center">
  **Gentleman's Wardrobe**  
  *Dress better. Feel confident. Make every occasion count.*
</p>
