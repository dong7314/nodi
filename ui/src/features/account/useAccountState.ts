import { useRef, useState } from "react";
import type { AuthDialogMode } from "../../AuthDialog";
import type { LocalAuthUser } from "../../account-store";

type AccountStateOptions = {
  initialAuthUser: LocalAuthUser | null;
};

export function useAccountState({ initialAuthUser }: AccountStateOptions) {
  const [loggingOut, setLoggingOut] = useState(false);
  const loggingOutRef = useRef(false);
  const [authUser, setAuthUser] = useState<LocalAuthUser | null>(
    initialAuthUser,
  );
  const [authDialogMode, setAuthDialogMode] = useState<AuthDialogMode | null>(
    null,
  );
  const [authenticating, setAuthenticating] = useState(false);
  const authenticatingRef = useRef(false);
  const [userName, setUserName] = useState(
    () => initialAuthUser?.name ?? "게스트",
  );
  const [registrationDirectoryRevision, setRegistrationDirectoryRevision] =
    useState(0);
  const [serverDirectoryUsers, setServerDirectoryUsers] = useState<
    LocalAuthUser[]
  >([]);

  return {
    loggingOut,
    setLoggingOut,
    loggingOutRef,
    authUser,
    setAuthUser,
    authDialogMode,
    setAuthDialogMode,
    authenticating,
    setAuthenticating,
    authenticatingRef,
    userName,
    setUserName,
    registrationDirectoryRevision,
    setRegistrationDirectoryRevision,
    serverDirectoryUsers,
    setServerDirectoryUsers,
  };
}
