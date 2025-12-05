import React, { useEffect, useState } from "react";
import "./App.css";
import config from "./config";

function App() {
  const [successMessage, setSuccessMessage] = useState();
  const [failureMessage, setFailureMessage] = useState();

  useEffect(() => {
    const getId = async () => {
      try {
        const resp = await fetch(config.backendUrl, {
          headers: { Accept: "application/json" },
        });

        const contentType = resp.headers.get("content-type") || "";
        const text = await resp.text(); // read raw body once
        console.log("Raw /api response:", text); // super useful for debugging

        let message;

        if (contentType.includes("application/json")) {
          const data = JSON.parse(text); // safe: we know it’s JSON
          message = data.message;
        } else {
          // Fallback – show whatever came back so the page doesn’t crash
          message = text;
        }

        setSuccessMessage(message);
        setFailureMessage(null);
      } catch (e) {
        console.error(e);
        setFailureMessage(e.message);
      }
    };

    getId();
  }, []);

  return (
    <div className="App">
      {!failureMessage && !successMessage ? "Fetching..." : null}
      {failureMessage ? failureMessage : null}
      {successMessage ? successMessage : null}
    </div>
  );
}

export default App;
