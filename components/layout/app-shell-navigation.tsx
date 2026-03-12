import Link from "next/link";
import type { NavGroup } from "./navigation";
import styles from "./app-shell.module.css";

interface AppShellNavigationProps {
  groups: NavGroup[];
}

export function AppShellNavigation({ groups }: AppShellNavigationProps) {
  return groups.map((group) => (
    <div key={group.group} className={styles.menuGroup}>
      <p className={styles.groupLabel}>{group.group}</p>
      <nav className={styles.menuList} aria-label={group.group}>
        {group.items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              data-nav-href={item.href}
              className={styles.menuLink}
            >
              <Icon size={18} />
              <span className={styles.menuLabel}>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  ));
}
