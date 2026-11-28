# Gentleman's Wardrobe

An AI men's stylist. Tell it your occasion, budget and colour, and it builds a full outfit from a catalog of 15 suit guides and 63 clothing items, then explains why.

**Live demo:** ADD_YOUR_NETLIFY_LINK
**Demo video:** ADD_YOUR_VIDEO_LINK
**Built for:** AI OpenBuild hackathon

## Who it is for and the problem

Young men who need to dress well for an interview, wedding or date but do not know which suit, shirt, tie or shoes work together or fit their budget. Style advice online is scattered and generic. This site gives one specific outfit for one specific situation.

## Main features

- **Ask the Stylist:** pick an occasion, a budget and a colour. The AI returns one complete outfit and a short reason.
- **Two outfit types:** a suit look (suit, shirt, tie, pocket square, shoes, belt, watch) or a smart-casual look (shirt, sweater, blazer, pants, shoes, belt, watch, outerwear, accessory).
- **Suit guides:** 15 suits with filters by occasion and colour, and a full guide for each (shirt, tie, shoes, belt, watch, glasses).
- **Reviews, terms and privacy pages.**

## How the AI is used

- **Model:** `openai/gpt-oss-20b`, called through the Groq API from a Netlify serverless function.
- **Role:** the AI chooses the outfit. It receives the user's occasion, budget and colour, the list of suits that fit the budget, and the catalog of items with their colours and formality. It replies with JSON: the outfit type, a suit id, item ids and a two-sentence reason.
- **Safety checks in code:** the budget is applied before the AI sees the suits, so it can only pick suits that fit. Every id the AI returns is checked against the catalog and the right slot (a tie cannot be returned as shoes). Invalid pieces are dropped.
- **Example input:** `{ "occasion": "wedding", "budget": 40000, "colorPref": "any" }`
- **Example output shape:** `{ "mode": "suit", "outfitId": "black", "reason": "...", "pieces": { "shirt": "shirt-white", "tie": "tie-black", "pocket": "pocket-white", "shoes": "shoes-black-oxford", "belt": "belt-black", "watch": "watch-steel-black" }, "fallback": false }`

## Tools, models and assets

| What                                   | Used for                                      |
| -------------------------------------- | --------------------------------------------- |
| Groq API, `openai/gpt-oss-20b`         | Outfit selection and reasoning                |
| Netlify (static hosting and Functions) | Hosting and the server-side AI call           |
| Google Gemini                          | All suit and clothing images are AI-generated |
| Claude (Anthropic)                     | AI assistance while developing the code       |
| Plain HTML, CSS and JavaScript         | Front end, no framework                       |

No datasets were used. The catalog (`data/outfits.json`, `data/items.json`) was written by hand for this project.

## Limitations and failure cases we tested

Tested with simulated AI responses and real catalog data:

- **The AI returns an id that does not exist:** the piece is dropped. If the suit id is wrong, the site falls back to the closest suit from our own guides and says so.
- **The AI returns invalid or fenced JSON:** fenced JSON is parsed. Unusable output triggers the same fallback.
- **The AI service is down or the key is missing:** the page shows a friendly "unavailable" message and a link to browse the suits.
- **Very low budget:** only budget-band suits are offered, so the choice is limited to 2 suits.

Known limits:

- Items have no prices, so the budget only affects the suit choice.
- Outfit quality depends on the model and can occasionally be odd. Colour and formality tags guide it but do not guarantee harmony.
- Reviews are saved in the visitor's own browser, so other visitors do not see them.
- The free Groq tier has rate limits.
- All images are AI-generated, so details such as stitching may not match real products.

## Privacy

Only the occasion, budget band and colour are sent to the AI. No names, emails or photos are collected. The API key is stored as a Netlify environment variable and never appears in the code.

## Run it locally

1. Install Node.js and the Netlify CLI: `npm install -g netlify-cli`
2. Create a file named `.env` containing one line: `GROQ_API_KEY=your_key_here` (a free key from console.groq.com/keys)
3. Run `netlify dev` and open the address it prints (usually http://localhost:8888)

## Deploy

Connect the GitHub repo to Netlify, add `GROQ_API_KEY` under Site settings, then Environment variables, and deploy.

## Team

- Irfan, second-year BTech CSE student, ACE Engineering College, Hyderabad
