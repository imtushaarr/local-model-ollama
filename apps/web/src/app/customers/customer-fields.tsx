import { inputClass } from "@/components/ui";
import { audiences, type Customer, customerTypes } from "@/lib/api";

export function CustomerFields({ customer }: { customer?: Customer }) {
  return (
    <>
      <label className="space-y-1 text-sm">
        <span>Name</span>
        <input name="name" required maxLength={200} defaultValue={customer?.name} className={inputClass} />
      </label>
      <label className="space-y-1 text-sm">
        <span>Type</span>
        <select name="type" defaultValue={customer?.type ?? "application"} className={inputClass}>
          {Object.entries(customerTypes).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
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
      <label className="space-y-1 text-sm">
        <span>External ID (optional)</span>
        <input name="externalId" maxLength={255} defaultValue={customer?.externalId ?? ""} className={inputClass} />
      </label>
    </>
  );
}

export const readCustomer = (form: FormData) => ({
  name: form.get("name"),
  type: form.get("type"),
  audience: form.get("audience"),
  externalId: String(form.get("externalId")).trim() || null,
});
