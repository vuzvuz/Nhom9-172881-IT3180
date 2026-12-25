async function destroyUserSessions(userId, sessionStore, exceptSessionId = null) {
  const sessions = await new Promise((resolve, reject) => {
    sessionStore.all((error, sessions) => {
      if (error) return reject(error);
      resolve(sessions || {});
    });
  });

  for (const [sessionId, data] of Object.entries(sessions)) {
    if (
      String(data.user?.id) === String(userId) &&
      sessionId !== exceptSessionId
    ) {
      await new Promise((resolve, reject) => {
        sessionStore.destroy(sessionId, (error) => {
          if (error) return reject(error);
          resolve();
        });
      });
    }
  }
}

module.exports = { destroyUserSessions };