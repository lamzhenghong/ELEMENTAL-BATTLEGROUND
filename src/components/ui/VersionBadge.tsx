import { GAME_BUILD, GAME_VERSION } from '../../config/gameVersion';

export default function VersionBadge() {
  return (
    <span className="release-badge" data-game-build={GAME_BUILD} title={`Version ${GAME_VERSION} / Build ${GAME_BUILD}`}>
      <b>v{GAME_VERSION}</b>
      <small><span className="sr-only">Build </span>{GAME_BUILD}</small>
    </span>
  );
}
