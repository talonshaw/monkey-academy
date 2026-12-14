import { FOOD_POOL } from '../core/foods';

/** 食物图鉴：独立覆盖页，和设置页不同层，返回后回到进入前的画面 */
export class CollectionView {
  private open = false;
  private readonly page: HTMLElement;
  private readonly grid: HTMLElement;
  private readonly countEl: HTMLElement;

  constructor(root: HTMLElement, onClose: () => void) {
    const page = root.querySelector<HTMLElement>('#collectionPage');
    const grid = root.querySelector<HTMLElement>('#colGrid');
    const count = root.querySelector<HTMLElement>('#colCount');
    const back = root.querySelector<HTMLButtonElement>('#closeCollection');
    if (!page || !grid || !count || !back) throw new Error('缺少图鉴页元素');
    this.page = page;
    this.grid = grid;
    this.countEl = count;

    back.addEventListener('click', () => onClose());
    this.page.addEventListener('click', (e) => {
      if (e.target === this.page) onClose();
    });
  }

  get isOpen(): boolean {
    return this.open;
  }

  show(): void {
    this.open = true;
    this.page.classList.add('show');
  }

  hide(): void {
    this.open = false;
    this.page.classList.remove('show');
  }

  render(collection: ReadonlyArray<number>, counts: ReadonlyArray<number> = []): void {
    this.countEl.textContent = `${collection.length}/${FOOD_POOL.length}`;
    this.grid.innerHTML = FOOD_POOL.map((food) => {
      const has = collection.includes(food.index);
      const times = has ? (counts[food.index] ?? 0) : 0;
      return `<div class="col-item${has ? '' : ' locked'}${food.rare ? ' rare' : ''}">
      <span class="ce">${has ? food.emoji : '❔'}</span>
      <span class="cn">${has ? food.label : '？？？'}</span>
      <span class="cc">×${times}</span>
    </div>`;
    }).join('');
  }
}
