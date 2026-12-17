import { useTranslation } from "react-i18next";
import { ExternalLink, Puzzle } from "lucide-react";
import { I18nKey } from "#/i18n/declaration";
import { NavigationLink } from "#/components/shared/navigation-link";
import { useActiveBackendContext } from "#/contexts/active-backend-context";
import { isNoBackend } from "#/api/backend-registry/active-store";
import { cloudIntegrationsUrl } from "#/utils/cloud-integrations-url";
import { cn } from "#/utils/utils";
import {
  SIDEBAR_ICON_SLOT_CLASS,
  SIDEBAR_ROW_INTERACTIVE_CLASS,
  sidebarNavLabelClassName,
  sidebarNavRowClassName,
} from "#/components/features/sidebar/sidebar-layout";

/** In-app Integrations (MCP marketplace) page the local backend owns. */
const LOCAL_INTEGRATIONS_PATH = "/mcp";

/**
 * Settings shortcut to the Integrations page.
 *
 * - Cloud backend: an external link to the instance's hosted
 *   `/settings/integrations` page (an OAuth flow the canvas cannot host). In
 *   locked-to-Cloud deployments this sits beside "All Cloud Settings".
 * - Local backend: the local backend already serves git itself, so this points
 *   at the in-app Integrations (MCP marketplace) route, which lists the git
 *   providers (GitHub, GitLab, Bitbucket) and other integrations.
 */
export function IntegrationsSettingsLink() {
  const { t } = useTranslation("openhands");
  const { active } = useActiveBackendContext();
  const { backend, orgId } = active;

  if (isNoBackend(backend)) return null;

  const label = t(I18nKey.SETTINGS$INTEGRATIONS_SETTINGS_LINK);

  if (backend.kind === "local") {
    return (
      <NavigationLink
        to={LOCAL_INTEGRATIONS_PATH}
        data-testid="settings-integrations-link"
        className={cn(
          sidebarNavRowClassName({ collapsed: false }),
          SIDEBAR_ROW_INTERACTIVE_CLASS.idle,
        )}
      >
        <span className={SIDEBAR_ICON_SLOT_CLASS}>
          <Puzzle className="size-4 shrink-0" aria-hidden />
        </span>
        <span className={cn(sidebarNavLabelClassName(false), "flex-1")}>
          {label}
        </span>
      </NavigationLink>
    );
  }

  const integrationsUrl = cloudIntegrationsUrl(backend, orgId);

  return (
    <a
      data-testid="settings-integrations-link"
      href={integrationsUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        sidebarNavRowClassName({ collapsed: false }),
        SIDEBAR_ROW_INTERACTIVE_CLASS.idle,
      )}
    >
      <span className={SIDEBAR_ICON_SLOT_CLASS}>
        <Puzzle className="size-4 shrink-0" aria-hidden />
      </span>
      <span className={cn(sidebarNavLabelClassName(false), "flex-1")}>
        {label}
      </span>
      <ExternalLink className="size-4 shrink-0 text-muted" aria-hidden />
    </a>
  );
}
