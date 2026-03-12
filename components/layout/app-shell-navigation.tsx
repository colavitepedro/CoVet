import Link from "next/link";
import type { NavGroup } from "./navigation";
import styles from "./app-shell.module.css";

interface AppShellNavigationProps {
  groups: NavGroup[];
}

export function AppShellNavigation({ groups }: AppShellNavigationProps) {
  return (
    <div className={styles.navigationStack}>
      {groups.map((group) => (
        <section key={group.group} className={styles.menuGroup}>
          <div className={styles.menuGroupHeader}>
            <p className={styles.groupLabel}>{group.group}</p>
            <span className={styles.groupCount}>{group.items.length}</span>
          </div>

          <nav className={styles.menuList} aria-label={group.group}>
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  data-nav-href={item.href}
                  data-prefetch-href={item.href}
                  prefetch
                  className={styles.menuLink}
                >
                  <span className={styles.menuLinkIcon} aria-hidden="true">
                    <Icon size={17} />
                  </span>
                  <span className={styles.menuLinkContent}>
                    <span className={styles.menuLabel}>{item.label}</span>
                  </span>
                </Link>
              );
            })}
          </nav>
        </section>
      ))}
    </div>
  );
}
