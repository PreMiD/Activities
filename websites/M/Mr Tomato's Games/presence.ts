const presence = new Presence({
  clientId: '1522087221107359876' // You must enter this yourself
})
const browsingTimestamp = Math.floor(Date.now() / 1000) // Show elapsed time

enum ActivityAssets {
  Logo = 'https://mrtomatosgame.io/wp-content/uploads/2023/03/mr-tomatos-95x95.jpg',
}

presence.on('UpdateData', async () => {
  // Get the current URL
  const { pathname } = document.location

  // Create the base presence data
  const presenceData: PresenceData = {
    largeImageKey: ActivityAssets.Logo, // Direct URL to the logo image
    details: 'Browsing Mr. Tomato\'s Games', // Show what the user is doing
    startTimestamp: browsingTimestamp // Show elapsed time
    
  }
  // Update the state based on the current page
  if (pathname === '/') {
    presenceData.state = 'Checking out the homepage'
    
  }
  else if (pathname === '/games/') {
    presenceData.state = 'Checking out the Games'
  }
   else if (pathname === '/page/2/') {
    presenceData.state = 'Checking out the second page of games'
  }
  else if (pathname === '/internal/') {
    presenceData.state = 'Internal page, he is an admin, maybe he is uploading more fun games!'
  }
   else if (pathname === '/ac/videos/') {
    presenceData.state = 'Checking out fun videos'
  }
   else if (pathname === '/app-download/') {
    presenceData.state = 'Downloading the app, or checking the platforms'
  }
  else if (pathname === '/about-fun-site/') {
    presenceData.state = 'Learning about the fun site'
  }
  else if (pathname.includes('/super-dark-deception/')) {
    presenceData.state = 'Playing Super Dark Deception'
  }
  else if (pathname.includes('/trollface-quest-horror-2/')) {
    presenceData.state = 'Playing Trollface Quest: Horror 2'
  }
  else if (pathname.includes('/mr-tomatos/')) {
    presenceData.state = 'Playing Mr. Tomatos'
  }
  else if (pathname.includes('/mr-tomatos-2/')) {
    presenceData.state = 'Playing Mr. Tomatos 2'
  }
  else if (pathname.includes('/mr-tomatos-3/')) {
    presenceData.state = 'Playing Mr. Tomatos 3'
  }
  else if (pathname.includes('/ms-lemons/')) {
    presenceData.state = 'Playing Ms. Lemons'
  }
  else if (pathname.includes('/ms-lemons-2/')) {
    presenceData.state = 'Playing Ms. Lemons 2'
  }
  else if (pathname.includes('/mr-tomatos-horror/')) {
    presenceData.state = 'Playing Mr. Tomatos: Horror'
  }
  else if (pathname.includes('/mr-tomatos-unblocked/')) {
    presenceData.state = 'Playing Mr. Tomatos: Unblocked'
  }
  else if (pathname.includes('/mr-tomatos-and-ms-lemons/')) {
    presenceData.state = 'Playing Mr. Tomatos and Ms. Lemons'
  }
  else if (pathname.includes('/mr-tomatos-online/')) {
    presenceData.state = 'Playing Mr. Tomatos: Online'
  }
  else if (pathname.includes('/backrooms/')) {
    presenceData.state = 'Playing Backrooms'
  }
  else if (pathname.includes('/hungry-lamu/')) {
    presenceData.state = 'Playing Hungry Lamu'
  }
  else if (pathname.includes('/undertale-enchanted-hd-remake/')) {
    presenceData.state = 'Playing Undertale: Enchanted HD Remake'
  }
  else if (pathname.includes('/baldis-fun-new-school-remastered/')) {
    presenceData.state = 'Playing Baldi\'s Fun New School: Remastered'
  }
  else if (pathname.includes('/fnaf-bizarre-custom-night/')) {
    presenceData.state = 'Playing FNAF: Bizarre Custom Night'
  }


  // Set the activity
  if (presenceData.state) {
    presence.setActivity(presenceData)
  }
  else {
    presence.clearActivity()
  }
})