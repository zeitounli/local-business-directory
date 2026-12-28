use anyhow::Result;

pub async fn run(province: Option<String>) -> Result<()> {
    println!("lbd-cli import-osm");
    match province {
        Some(p) => println!("target province: {}", p),
        None => println!("target province: (none)"),
    }
    println!("not implemented yet — will port scripts/import-all-osm.js in a later phase.");
    Ok(())
}
