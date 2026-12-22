import { SelectGroup, SelectItem, SelectLabel } from '@/components/ui/select'
import type { PettyCashCategory } from '@/lib/types/pettyCash'
import { categoryLabel, groupCategoriesByDepartment } from '../categoryGroups'

/** The options of a category Select: a heading per department, its categories beneath. */
const CategorySelectOptions = ({ categories }: { categories: PettyCashCategory[] }) => (
  <>
    {groupCategoriesByDepartment(categories).map((group) => (
      <SelectGroup key={group.key}>
        <SelectLabel>{group.label}</SelectLabel>
        {group.categories.map((category) => (
          <SelectItem key={category.id} value={category.id} label={categoryLabel(category)}>
            {category.name}
          </SelectItem>
        ))}
      </SelectGroup>
    ))}
  </>
)

export default CategorySelectOptions
