use anyhow::Result;
use std::path::Path;

pub fn run() -> Result<()> {
    let businesses = Path::new("data/businesses.json");
    let provinces = Path::new("data/provinces");

    println!("lbd-cli validate (skeleton)");
    println!("businesses.json exists: {}", businesses.exists());
    println!("data/provinces exists: {}", provinces.exists());

    println!("not implemented yet — this command currently only checks file presence.");
    Ok(())
}
