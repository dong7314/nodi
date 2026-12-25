import "@blocknote/mantine/style.css";
import { useState } from "react";
import { bootstrapLocalAuth } from "./account-store";
import { Workspace } from "./features/workspace/Workspace";
import { WorkspaceCacheFailure } from "./features/workspace/WorkspaceCacheFailure";

function App() {
  const [initialSession] = useState(() => {
    try {
      return { user: bootstrapLocalAuth(), error: null };
    } catch (error) {
      return {
        user: null,
        error:
          error instanceof Error
            ? error.message
            : "작업 공간을 안전하게 불러오지 못했어요.",
      };
    }
  });
  // Do not mount stores or editors when private cache isolation failed.
  if (initialSession.error)
    return <WorkspaceCacheFailure message={initialSession.error} />;
  return <Workspace initialAuthUser={initialSession.user} />;
}

export default App;
