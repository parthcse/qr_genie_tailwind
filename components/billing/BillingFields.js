import { FaBuilding, FaCity, FaFileInvoice, FaFlag, FaHashtag, FaMap, FaMapMarkerAlt, FaUser } from "react-icons/fa";
import { AuthInput, AuthSelect } from "@/components/auth/AuthShell";
import { COUNTRIES, INDIAN_STATES, isIndia } from "@/lib/billing/billingDetails";

/**
 * The billing details form fields (lib/billing/billingDetails.js), shared by the checkout step on the billing page and
 * the account page's Billing tab. In India the state is a list (it decides which GST applies) and the PIN code and
 * GSTIN are checked; elsewhere they're free text. checkout: mark the fields a plan needs as required.
 * values: the eight fields; onChange(name, value); errors: { field: message }.
 */
export default function BillingFields({ values, onChange, errors = {}, checkout = false, idPrefix = "billing" }) {
  const india = isIndia(values.billingCountry);
  const field = (name) => ({
    id: `${idPrefix}-${name}`,
    name,
    value: values[name] || "",
    error: errors[name],
    onChange: (event) => onChange(name, event.target.value),
  });
  // A country typed before the list existed (or not in it) stays shown, so nothing is lost by opening the form
  const listed = !values.billingCountry || COUNTRIES.includes(values.billingCountry);
  const stateListed = !values.billingState || INDIAN_STATES.includes(values.billingState);

  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
      <AuthInput {...field("billingName")} label="Name on the invoice" icon={FaUser} autoComplete="name" required={checkout} />
      <AuthInput {...field("billingCompany")} label="Company (optional)" icon={FaBuilding} autoComplete="organization" />
      <div className="md:col-span-2">
        <AuthSelect {...field("billingCountry")} label="Country" icon={FaFlag} autoComplete="country-name" required={checkout}>
          <option value="">Choose your country</option>
          {!listed && <option value={values.billingCountry}>{values.billingCountry}</option>}
          <option value="India">India</option>
          <option disabled>──────────</option>
          {COUNTRIES.filter((name) => name !== "India").map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </AuthSelect>
      </div>
      <div className="md:col-span-2">
        <AuthInput {...field("billingAddress")} label="Address" icon={FaMapMarkerAlt} autoComplete="street-address" placeholder="Building, street and area" required={checkout} />
      </div>
      <AuthInput {...field("billingCity")} label="City" icon={FaCity} autoComplete="address-level2" required={checkout} />
      {india ? (
        <AuthSelect {...field("billingState")} label="State" icon={FaMap} autoComplete="address-level1" required={checkout}>
          <option value="">Choose your state</option>
          {!stateListed && <option value={values.billingState}>{values.billingState}</option>}
          {INDIAN_STATES.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </AuthSelect>
      ) : (
        <AuthInput {...field("billingState")} label="State / region (optional)" icon={FaMap} autoComplete="address-level1" />
      )}
      <AuthInput
        {...field("billingZipCode")}
        label={india ? "PIN code" : "Postal code (optional)"}
        icon={FaHashtag}
        autoComplete="postal-code"
        inputMode={india ? "numeric" : undefined}
        required={checkout && india}
      />
      <AuthInput
        {...field("taxId")}
        label={india ? "GSTIN (optional)" : "Tax ID / VAT number (optional)"}
        icon={FaFileInvoice}
        hint={india ? "Add it to get a GST invoice in your business's name." : undefined}
        autoCapitalize="characters"
      />
    </div>
  );
}
