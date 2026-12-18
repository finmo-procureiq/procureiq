export const DEFAULT_DEPARTMENTS = ['IT','Finance','HR','GatewayOps','Compliance','FinOps','RevOps','Customer Success','Legal','Marketing','Sales','Admin']

// Department names for the dropdowns (all entities the user belongs to; row-level security scopes it).
// Falls back to the built-in list if the table is empty or not available yet.
export async function loadDepartmentNames(supabase: any): Promise<string[]> {
  try {
    const { data, error } = await supabase.from('po_departments').select('name')
    if (error || !data?.length) return DEFAULT_DEPARTMENTS
    return Array.from(new Set<string>(data.map((d: any) => d.name))).sort()
  } catch { return DEFAULT_DEPARTMENTS }
}
