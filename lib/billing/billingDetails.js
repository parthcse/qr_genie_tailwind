// Billing details: what a paid plan needs for its GST tax invoice, and the checks. Shared by the browser (the checkout
// step on the billing page and the account page's Billing tab) and the server (api/account/billing and checkout).
// Sign-up asks only for a name, email and password; these are asked for the first time someone buys a plan.
import { STATES, findStateCode, isValidGstin, normalizeGstin } from "@/lib/invoices/gst";

// Country names as shown and stored (a fixed list, so the browser and the server always agree)
export const COUNTRIES = "Afghanistan|Åland Islands|Albania|Algeria|American Samoa|Andorra|Angola|Anguilla|Antigua & Barbuda|Argentina|Armenia|Aruba|Australia|Austria|Azerbaijan|Bahamas|Bahrain|Bangladesh|Barbados|Belarus|Belgium|Belize|Benin|Bermuda|Bhutan|Bolivia|Bosnia & Herzegovina|Botswana|Brazil|British Indian Ocean Territory|British Virgin Islands|Brunei|Bulgaria|Burkina Faso|Burundi|Cambodia|Cameroon|Canada|Cape Verde|Caribbean Netherlands|Cayman Islands|Central African Republic|Chad|Chile|China|Christmas Island|Cocos (Keeling) Islands|Colombia|Comoros|Congo - Brazzaville|Congo - Kinshasa|Cook Islands|Costa Rica|Côte d'Ivoire|Croatia|Cuba|Curaçao|Cyprus|Czechia|Denmark|Djibouti|Dominica|Dominican Republic|Ecuador|Egypt|El Salvador|Equatorial Guinea|Eritrea|Estonia|Eswatini|Ethiopia|Falkland Islands|Faroe Islands|Fiji|Finland|France|French Guiana|French Polynesia|Gabon|Gambia|Georgia|Germany|Ghana|Gibraltar|Greece|Greenland|Grenada|Guadeloupe|Guam|Guatemala|Guernsey|Guinea|Guinea-Bissau|Guyana|Haiti|Honduras|Hong Kong|Hungary|Iceland|India|Indonesia|Iran|Iraq|Ireland|Isle of Man|Israel|Italy|Jamaica|Japan|Jersey|Jordan|Kazakhstan|Kenya|Kiribati|Kosovo|Kuwait|Kyrgyzstan|Laos|Latvia|Lebanon|Lesotho|Liberia|Libya|Liechtenstein|Lithuania|Luxembourg|Macao|Madagascar|Malawi|Malaysia|Maldives|Mali|Malta|Marshall Islands|Martinique|Mauritania|Mauritius|Mayotte|Mexico|Micronesia|Moldova|Monaco|Mongolia|Montenegro|Montserrat|Morocco|Mozambique|Myanmar (Burma)|Namibia|Nauru|Nepal|Netherlands|New Caledonia|New Zealand|Nicaragua|Niger|Nigeria|Niue|Norfolk Island|North Korea|North Macedonia|Northern Mariana Islands|Norway|Oman|Pakistan|Palau|Palestinian Territories|Panama|Papua New Guinea|Paraguay|Peru|Philippines|Pitcairn Islands|Poland|Portugal|Puerto Rico|Qatar|Réunion|Romania|Russia|Rwanda|Samoa|San Marino|São Tomé & Príncipe|Saudi Arabia|Senegal|Serbia|Seychelles|Sierra Leone|Singapore|Sint Maarten|Slovakia|Slovenia|Solomon Islands|Somalia|South Africa|South Korea|South Sudan|Spain|Sri Lanka|St. Barthélemy|St. Helena|St. Kitts & Nevis|St. Lucia|St. Martin|St. Pierre & Miquelon|St. Vincent & Grenadines|Sudan|Suriname|Svalbard & Jan Mayen|Sweden|Switzerland|Syria|Taiwan|Tajikistan|Tanzania|Thailand|Timor-Leste|Togo|Tokelau|Tonga|Trinidad & Tobago|Tunisia|Türkiye|Turkmenistan|Turks & Caicos Islands|Tuvalu|U.S. Virgin Islands|Uganda|Ukraine|United Arab Emirates|United Kingdom|United States|Uruguay|Uzbekistan|Vanuatu|Vatican City|Venezuela|Vietnam|Wallis & Futuna|Western Sahara|Yemen|Zambia|Zimbabwe".split("|");
const INDIA = "India";
// Other ways people wrote a country before it was a list
const COUNTRY_ALIASES = {
  usa: "United States", us: "United States", unitedstatesofamerica: "United States", america: "United States",
  uk: "United Kingdom", greatbritain: "United Kingdom", england: "United Kingdom", scotland: "United Kingdom", wales: "United Kingdom",
  uae: "United Arab Emirates", turkey: "Türkiye", hongkongsarchina: "Hong Kong", bharat: INDIA, ind: INDIA,
  korea: "South Korea", czechrepublic: "Czechia", burma: "Myanmar (Burma)", myanmar: "Myanmar (Burma)",
};
const squash = (text) => String(text || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/&/g, "and").replace(/[^a-z]/g, "");
const COUNTRY_BY_KEY = Object.fromEntries(COUNTRIES.map((name) => [squash(name), name]));

/** "india", "USA", "United Kingdom" → the name in COUNTRIES; null when it isn't recognised */
export function findCountry(text) {
  const key = squash(text);
  return COUNTRY_BY_KEY[key] || COUNTRY_ALIASES[key] || null;
}

/** Indian states and union territories for the State list, by name */
export const INDIAN_STATES = Object.entries(STATES)
  .filter(([code]) => code !== "97")
  .map(([, name]) => name)
  .sort((a, b) => a.localeCompare(b, "en"));

export const BILLING_FIELDS = ["billingName", "billingCompany", "billingAddress", "billingCity", "billingState", "billingZipCode", "billingCountry", "taxId"];
const MAX = { billingName: 120, billingCompany: 120, billingAddress: 300, billingCity: 100, billingState: 100, billingZipCode: 20, billingCountry: 60, taxId: 30 };
const clean = (value, max) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) || null : null);

/**
 * Cleans and checks billing details. Formats are always checked (a PIN code in India is 6 digits, a GSTIN must be a
 * real one); with complete: true the details must also be enough for an invoice: name, address, city and country,
 * plus the state and PIN code in India (the state decides which GST applies). Returns { data, errors }: data has every
 * field (null when empty), errors maps a field to what to fix.
 */
export function checkBillingDetails(input = {}, { complete = false } = {}) {
  const data = Object.fromEntries(BILLING_FIELDS.map((field) => [field, clean(input[field], MAX[field])]));
  const errors = {};

  if (data.billingCountry) {
    const country = findCountry(data.billingCountry);
    if (country) data.billingCountry = country;
    else errors.billingCountry = "Choose your country from the list.";
  }
  const india = data.billingCountry === INDIA;

  if (india && data.taxId) {
    if (isValidGstin(data.taxId)) {
      data.taxId = normalizeGstin(data.taxId);
      // A registered business's state is in its GSTIN
      if (!data.billingState) data.billingState = STATES[data.taxId.slice(0, 2)] || null;
    } else {
      errors.taxId = "Enter a valid 15-character GSTIN, or leave it empty.";
    }
  }
  if (india && data.billingState) {
    const code = findStateCode(data.billingState);
    if (code && STATES[code]) data.billingState = STATES[code];
    else errors.billingState = "Choose your state from the list.";
  }
  if (india && data.billingZipCode && !/^\d{6}$/.test(data.billingZipCode.replace(/\s/g, ""))) {
    errors.billingZipCode = "A PIN code has 6 digits.";
  } else if (india && data.billingZipCode) {
    data.billingZipCode = data.billingZipCode.replace(/\s/g, "");
  }

  if (complete) {
    const need = (field, message) => {
      if (!data[field] && !errors[field]) errors[field] = message;
    };
    need("billingName", "Enter the name for your invoice.");
    need("billingAddress", "Enter your address.");
    need("billingCity", "Enter your city.");
    need("billingCountry", "Choose your country.");
    if (india) {
      need("billingState", "Choose your state: it decides which GST applies.");
      need("billingZipCode", "Enter your PIN code.");
    }
  }
  return { data, errors };
}

/** Whether an account's saved billing details are enough to buy a plan */
export const billingComplete = (user) => Object.keys(checkBillingDetails(user || {}, { complete: true }).errors).length === 0;

/**
 * What to put in the checkout form when nothing is saved yet: the saved billing details, else what the account page
 * has, and India for people paying in rupees
 */
export function billingStartingValues(user, currency) {
  const saved = BILLING_FIELDS.some((field) => field !== "taxId" && user?.[field]);
  const from = (billing, general) => (saved ? user?.[billing] : user?.[billing] || user?.[general]) || "";
  return {
    billingName: user?.billingName || user?.name || "",
    billingCompany: from("billingCompany", "company"),
    billingAddress: from("billingAddress", "address"),
    billingCity: from("billingCity", "city"),
    billingState: from("billingState", "state"),
    billingZipCode: from("billingZipCode", "zipCode"),
    billingCountry: findCountry(from("billingCountry", "country")) || (currency === "INR" ? INDIA : ""),
    taxId: user?.taxId || "",
  };
}

export const isIndia = (country) => findCountry(country) === INDIA;
