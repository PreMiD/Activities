import { Assets } from "premid";

const presence = new Presence({
  clientId: "1581004354754711604",
});

const browsingTimestamp = Math.floor(Date.now() / 1000);

enum ActivityAssets {
  Logo = "https://cdn.aptoide.com/imgs/a/4/b/a4bbd595810be21668acd5f2f0d77ef5_icon.png",
}

presence.on("UpdateData", () => {
  const username = localStorage.getItem("name")?.trim() || "Unknown";

  const presenceData: PresenceData = {
    largeImageKey: ActivityAssets.Logo,
    smallImageKey: Assets.Play,
    smallImageText: "Mope.io",
    startTimestamp: browsingTimestamp,
  };

  const modal = document.querySelector(".modalViewport.modalViewport--surface");
  const gameUI = document.querySelector("#gameUI");

  if (modal) {
    // Viewing a modal (shop, settings, etc.)
    presenceData.details = `Viewing ${modal.querySelector("h2")?.textContent?.trim() || "a menu"}`;
    presenceData.state = `Username: ${username}`;
  }
  else if (gameUI) {
    // In game
    presenceData.details = `Current Server: ${document.querySelector(".headTitle")?.textContent?.trim() || "Unknown"}`;

    const animalImage = document.querySelector<HTMLImageElement>(
      'img[src*="animals/"]',
    );
    if (animalImage?.src)
      presenceData.largeImageKey = animalImage.src;

    const leaderboard = document.querySelector("#leaderboardContent");

    if (!leaderboard) {
      presenceData.state = "Loading game...";
    }
    else {
      let rank: string | undefined;
      let score: string | undefined;

      for (const row of Array.from(leaderboard.children)) {
        if (row.querySelector(".leaderboardName")?.textContent?.trim() === username) {
          rank = row.querySelector(".leaderboardRank")?.textContent?.trim().slice(0, -1);
          score = row.querySelector(".leaderboardScore")?.textContent?.trim().slice(0, -1);
          break;
        }
      }

      presenceData.state = rank !== undefined || score !== undefined
        ? `${rank ?? "?"}. ${username} | Score: ${score ?? "?"}`
        : `Failed to fetch local player data for ${username}`;
    }
  }
  else {
    // Main menu
    presenceData.details = "In the menu";
    presenceData.state = `Choosing name: ${username}`;
  }

  presence.setActivity(presenceData);
});