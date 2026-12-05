import { inputClass } from "@/components/ui";
import { audiences, type Customer } from "@/lib/api";

export function CustomerFields({ customer }: { customer?: Customer }) {
  return (
    <>
      <label className="space-y-1 text-sm">
        <span>Name</span>
        <input name="name" required maxLength={200} defaultValue={customer?.name} className={inputClass} />
      </label>
      <label className="space-y-1 text-sm">
        <span>For</span>
        <select name="audience" defaultValue={customer?.audience ?? "internal"} className={inputClass}>
          {Object.entries(audiences).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {/* For matching your own system. Rarely wanted at first, so only offered when editing. */}
      {customer && (
        <label className="space-y-1 text-sm">
          <span>External ID (optional)</span>
          <input name="externalId" maxLength={255} defaultValue={customer.externalId ?? ""} className={inputClass} />
        </label>
      )}
    </>
  );
}

export const readCustomer = (form: FormData) => ({
  name: form.get("name"),
  audience: form.get("audience"),
  externalId: String(form.get("externalId") ?? "").trim() || null,
});
